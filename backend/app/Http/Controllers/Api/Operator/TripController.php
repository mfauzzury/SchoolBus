<?php

namespace App\Http\Controllers\Api\Operator;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use App\Services\LiveTrip;
use App\Services\TripRoster;

class TripController extends Controller
{
    /**
     * All of today's trips, for the Tracker page. A trip exists once its driver
     * has opened the app that day. Polled while the page is open.
     */
    public function index(TripRoster $roster, LiveTrip $live)
    {
        return Trip::onLocalDay()
            ->with(['route', 'bus', 'staff', 'location'])
            ->orderBy('id')
            ->get()
            ->map(fn (Trip $trip) => $live->present(
                $trip,
                $live->students($trip, $roster->for($trip)->pluck('student')),
            ));
    }
}
