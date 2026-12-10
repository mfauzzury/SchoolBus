<?php

namespace App\Services;

use App\Models\BoardingEvent;
use App\Models\Student;
use App\Models\Trip;
use Illuminate\Support\Collection;

/**
 * A trip as the tracking pages show it: the operator's Tracker and the parent's
 * Track. Who may see which children, and the position, is the caller's call.
 */
class LiveTrip
{
    /**
     * @param  Collection<int, Student>  $students  the children to list
     * @return Collection<int, array<string, mixed>>
     */
    public function students(Trip $trip, Collection $students): Collection
    {
        $events = BoardingEvent::where('trip_id', $trip->id)
            ->whereIn('student_id', $students->pluck('id'))
            ->get()
            ->groupBy('student_id');

        return $students->map(function (Student $student) use ($events) {
            $own = $events->get($student->id, collect());

            return [
                'id' => $student->id,
                'full_name' => $student->full_name,
                'boarded_at' => $own->firstWhere('event_type', 'boarded')?->recorded_at,
                'alighted_at' => $own->firstWhere('event_type', 'alighted')?->recorded_at,
                'absent' => $own->contains('event_type', 'absent'),
            ];
        })->values();
    }

    /**
     * Needs the trip's route, bus, staff and location. The position is only ever
     * given while the trip is running.
     *
     * @param  Collection<int, array<string, mixed>>  $students  from students()
     * @return array<string, mixed>
     */
    public function present(Trip $trip, Collection $students, bool $showPosition = true): array
    {
        $location = $showPosition && $trip->status === 'active' ? $trip->location : null;

        return [
            'id' => $trip->id,
            'direction' => $trip->direction,
            'status' => $trip->status,
            'started_at' => $trip->started_at,
            'ended_at' => $trip->ended_at,
            'route' => ['id' => $trip->route->id, 'name' => $trip->route->name],
            'bus' => $trip->bus ? ['id' => $trip->bus->id, 'plate_number' => $trip->bus->plate_number] : null,
            'driver' => $trip->staff
                ? ['id' => $trip->staff->id, 'full_name' => $trip->staff->full_name, 'phone' => $trip->staff->phone]
                : null,
            'location' => $location ? [
                'lat' => (float) $location->lat,
                'lng' => (float) $location->lng,
                'heading' => $location->heading,
                'speed' => $location->speed,
                'recorded_at' => $location->recorded_at,
            ] : null,
            'students' => $students,
        ];
    }
}
