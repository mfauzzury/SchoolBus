<?php

namespace App\Http\Controllers\Api\Driver;

use App\Http\Controllers\Controller;
use App\Models\BoardingEvent;
use App\Models\Route;
use App\Models\Student;
use App\Models\Trip;
use App\Models\TripLocation;
use App\Services\TripRoster;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TripController extends Controller
{
    public function __construct(private readonly TripRoster $roster)
    {
    }

    /**
     * Trips aren't pre-scheduled by any generator today — the driver's
     * assigned routes are materialized into (find-or-create) today's pickup
     * and dropoff trips on demand, the first time they're asked for each day.
     */
    public function today(Request $request)
    {
        $staff = $request->user()->staff;

        $routes = Route::where('driver_id', $staff->id)->get();

        $trips = collect();
        foreach ($routes as $route) {
            foreach (['pickup', 'dropoff'] as $direction) {
                $trip = Trip::where('route_id', $route->id)
                    ->where('direction', $direction)
                    ->onLocalDay()
                    ->first();

                if (! $trip) {
                    $trip = Trip::create([
                        'route_id' => $route->id,
                        'staff_id' => $staff->id,
                        'bus_id' => $route->bus_id,
                        'direction' => $direction,
                        'status' => 'scheduled',
                    ]);
                }

                $trips->push($trip->load('route'));
            }
        }

        return $trips->values();
    }

    public function start(Request $request, Trip $trip)
    {
        $this->authorizeTrip($request, $trip);

        $trip->update(['status' => 'active', 'started_at' => now()]);

        return $trip;
    }

    public function end(Request $request, Trip $trip)
    {
        $this->authorizeTrip($request, $trip);

        $trip->update(['status' => 'completed', 'ended_at' => now()]);

        return $trip;
    }

    public function postLocation(Request $request, Trip $trip)
    {
        $this->authorizeTrip($request, $trip);

        // A trip that isn't running has no bus to follow. The app stops sharing
        // location when it sees this, so a forgotten tracker can't run all day.
        // Checked here as well as by the scheduler: this is where positions come in.
        if ($trip->isForgotten()) {
            $trip->endAsForgotten();
        }

        abort_unless($trip->status === 'active', 409, 'This trip is not in progress.');

        $data = $request->validate([
            'lat' => 'required|numeric|between:-90,90',
            'lng' => 'required|numeric|between:-180,180',
            'heading' => 'nullable|numeric|between:0,360',
            'speed' => 'nullable|numeric|min:0',
        ]);

        $location = TripLocation::updateOrCreate(
            ['trip_id' => $trip->id],
            [...$data, 'recorded_at' => now()],
        );

        return $location;
    }

    public function roster(Request $request, Trip $trip)
    {
        $this->authorizeTrip($request, $trip);

        $rows = $this->roster->for($trip);

        $eventsByStudent = BoardingEvent::where('trip_id', $trip->id)->get()->groupBy('student_id');

        return $rows->map(function (array $row) use ($eventsByStudent) {
            $student = $row['student'];
            $events = $eventsByStudent->get($student->id, collect());

            // Only what the driver needs on the bus — never fees, billing or the
            // child's birth date, which the full record carries.
            return [
                'id' => $student->id,
                'full_name' => $student->full_name,
                'school_name' => $student->school_name,
                'avatar_url' => $student->avatar_url,
                'teacher_name' => $student->teacher_name,
                'class_name' => $student->class_name,
                'school_phone' => $student->school_phone,
                'parent_profile' => $student->parentProfile,
                // The stop where the driver picks up or drops off this child on this trip.
                // Usually their own pickup stop; a transit center when their day goes through one.
                'pickup_stop' => $row['stop'],
                'board_stop' => $row['board_stop'],
                'alight_stop' => $row['alight_stop'],
                // Set when the child goes via a transit center on this trip: 'drop' there or 'pick' up there.
                'transit' => $row['transit'],
                'boarded' => $events->contains('event_type', 'boarded'),
                'alighted' => $events->contains('event_type', 'alighted'),
                'absent' => $events->contains('event_type', 'absent'),
                'status' => $this->statusOf($events),
            ];
        })->values();
    }

    public function boardStudent(Request $request, Trip $trip, Student $student)
    {
        return $this->recordBoardingEvent($request, $trip, $student, 'boarded');
    }

    public function alightStudent(Request $request, Trip $trip, Student $student)
    {
        return $this->recordBoardingEvent($request, $trip, $student, 'alighted');
    }

    /**
     * Sets where a child is on this trip: waiting, boarded, alighted or absent
     * ("not coming"). It says what the state should be rather than what just
     * happened, so a tap that is sent twice, or a few seconds late after the
     * signal came back, always ends up in the right place. Undo is
     * simply setting the earlier state.
     */
    public function setStudentStatus(Request $request, Trip $trip, Student $student)
    {
        $this->authorizeTrip($request, $trip);

        $data = $request->validate(['status' => 'required|in:waiting,boarded,alighted,absent']);

        if (! $this->roster->includes($trip, $student)) {
            abort(422, 'This student is not on this trip\'s route.');
        }

        // A child who got off must have got on first.
        $wanted = match ($data['status']) {
            'waiting' => [],
            'boarded' => ['boarded'],
            'alighted' => ['boarded', 'alighted'],
            'absent' => ['absent'],
        };

        DB::transaction(function () use ($request, $trip, $student, $wanted) {
            BoardingEvent::where('trip_id', $trip->id)->where('student_id', $student->id)
                ->whereNotIn('event_type', $wanted)->delete();

            foreach ($wanted as $type) {
                BoardingEvent::firstOrCreate(
                    ['trip_id' => $trip->id, 'student_id' => $student->id, 'event_type' => $type],
                    ['recorded_at' => now(), 'recorded_by_staff_id' => $request->user()->staff->id],
                );
            }
        });

        return ['student_id' => $student->id, 'status' => $data['status']];
    }

    private function statusOf($events): string
    {
        return match (true) {
            $events->contains('event_type', 'absent') => 'absent',
            $events->contains('event_type', 'alighted') => 'alighted',
            $events->contains('event_type', 'boarded') => 'boarded',
            default => 'waiting',
        };
    }

    private function recordBoardingEvent(Request $request, Trip $trip, Student $student, string $eventType)
    {
        $this->authorizeTrip($request, $trip);

        if (! $this->roster->includes($trip, $student)) {
            abort(422, 'This student is not on this trip\'s route.');
        }

        $event = BoardingEvent::firstOrCreate(
            ['trip_id' => $trip->id, 'student_id' => $student->id, 'event_type' => $eventType],
            ['recorded_at' => now(), 'recorded_by_staff_id' => $request->user()->staff->id],
        );

        return response()->json($event, $event->wasRecentlyCreated ? 201 : 200);
    }

    /**
     * A driver may only start/end/ping/roster/board on their own trip —
     * distinct from BelongsToTenant's resolveRouteBinding, which only
     * enforces tenant isolation, not per-driver ownership within a tenant.
     */
    private function authorizeTrip(Request $request, Trip $trip): void
    {
        if ($trip->staff_id !== $request->user()->staff->id) {
            abort(403, 'You may only act on your own trips.');
        }
    }
}
