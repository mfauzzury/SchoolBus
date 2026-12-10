<?php

namespace App\Http\Controllers\Api\ParentPortal;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\StudentRide;
use App\Models\Trip;
use App\Services\LiveTrip;
use App\Services\TripRoster;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class TripController extends Controller
{
    public function __construct(private readonly TripRoster $roster, private readonly LiveTrip $live)
    {
    }

    /**
     * Today's trips that carry one of this parent's children. A trip exists once
     * the driver has opened the app that day. Polled by the Track page.
     */
    public function index(Request $request)
    {
        $children = $request->user()->parentProfile
            ->students()
            ->where('enrollment_status', 'active')
            ->orderBy('created_at')
            ->get();

        // A child's own route, plus any route that carries them today instead (transit center).
        $routeIds = StudentRide::whereIn('student_id', $children->modelKeys())
            ->activeOn(now()->setTimezone(config('app.billing_timezone')))
            ->pluck('route_id')
            ->concat($children->pluck('route_id'))
            ->filter()
            ->unique();

        return Trip::onLocalDay()
            ->whereIn('route_id', $routeIds)
            ->with(['route', 'bus', 'staff', 'location'])
            ->orderBy('id')
            ->get()
            ->map(fn (Trip $trip) => $this->present($trip, $children))
            ->filter()
            ->values();
    }

    /**
     * @param  Collection<int, Student>  $children  this parent's children only
     * @return ?array<string, mixed> null when none of them is on this trip
     */
    private function present(Trip $trip, Collection $children): ?array
    {
        $riders = $children->filter(fn (Student $child) => $this->roster->includes($trip, $child));

        if ($riders->isEmpty()) {
            return null;
        }

        $students = $this->live->students($trip, $riders);

        // The parent follows the bus only while it still has a reason to: once
        // their children are off it (or not coming), where it goes next is about
        // other people's children.
        $stillNeeded = $students->contains(fn (array $s) => ! $s['alighted_at'] && ! $s['absent']);

        return $this->live->present($trip, $students, $stillNeeded);
    }
}
