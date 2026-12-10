<?php

namespace Tests\Feature\ParentPortal;

use App\Models\BoardingEvent;
use App\Models\BusOperator;
use App\Models\Route;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Trip;
use App\Models\TripLocation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

class TripControllerTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    /**
     * A parent with one child on a route whose morning bus is out and reporting.
     *
     * @return array{0: User, 1: Student, 2: Trip, 3: Staff}
     */
    private function busOnTheRoad(?BusOperator $tenant = null): array
    {
        $tenant ??= $this->createTenant();
        [$parentUser, $parent] = $this->createParent($tenant);
        [, $driver] = $this->createDriver($tenant);
        $route = Route::factory()->create(['tenant_id' => $tenant->id, 'driver_id' => $driver->id]);
        $child = Student::factory()->create(['tenant_id' => $tenant->id, 'parent_id' => $parent->id, 'route_id' => $route->id]);
        $trip = Trip::create(['tenant_id' => $tenant->id, 'route_id' => $route->id, 'staff_id' => $driver->id, 'direction' => 'pickup', 'status' => 'active', 'started_at' => now()]);
        TripLocation::create(['tenant_id' => $tenant->id, 'trip_id' => $trip->id, 'lat' => 3.139, 'lng' => 101.6869, 'recorded_at' => now()]);

        return [$parentUser, $child, $trip, $driver];
    }

    private function mark(Trip $trip, Student $child, Staff $driver, string $event): void
    {
        BoardingEvent::create(['tenant_id' => $trip->tenant_id, 'trip_id' => $trip->id, 'student_id' => $child->id, 'event_type' => $event, 'recorded_at' => now(), 'recorded_by_staff_id' => $driver->id]);
    }

    public function test_parent_sees_the_bus_carrying_their_child(): void
    {
        [$parentUser, $child, $trip, $driver] = $this->busOnTheRoad();

        $this->actingAs($parentUser)->getJson('/api/parent/trips')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $trip->id)
            ->assertJsonPath('0.status', 'active')
            ->assertJsonPath('0.location.lat', 3.139)
            ->assertJsonPath('0.location.lng', 101.6869)
            ->assertJsonPath('0.driver.phone', $driver->phone)
            ->assertJsonPath('0.students.0.id', $child->id)
            ->assertJsonPath('0.students.0.boarded_at', null);
    }

    public function test_parent_sees_only_their_own_children_and_routes(): void
    {
        $tenant = $this->createTenant();
        [$parentUser, $child, $trip] = $this->busOnTheRoad($tenant);
        // Another family on the same bus, and another bus with none of this parent's children.
        [, $other] = $this->createParent($tenant);
        Student::factory()->create(['tenant_id' => $tenant->id, 'parent_id' => $other->id, 'route_id' => $trip->route_id]);
        $this->busOnTheRoad($tenant);
        $this->busOnTheRoad();

        $this->actingAs($parentUser)->getJson('/api/parent/trips')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonCount(1, '0.students')
            ->assertJsonPath('0.students.0.id', $child->id);
    }

    public function test_position_is_hidden_once_the_child_is_dropped_off_or_not_coming(): void
    {
        foreach (['alighted', 'absent'] as $event) {
            [$parentUser, $child, $trip, $driver] = $this->busOnTheRoad();
            $this->mark($trip, $child, $driver, $event);

            $this->actingAs($parentUser)->getJson('/api/parent/trips')
                ->assertOk()
                ->assertJsonPath('0.location', null);
        }
    }

    public function test_position_stays_while_a_brother_or_sister_is_still_on_the_bus(): void
    {
        [$parentUser, $child, $trip, $driver] = $this->busOnTheRoad();
        Student::factory()->create(['tenant_id' => $child->tenant_id, 'parent_id' => $child->parent_id, 'route_id' => $trip->route_id]);
        $this->mark($trip, $child, $driver, 'alighted');

        $this->actingAs($parentUser)->getJson('/api/parent/trips')
            ->assertOk()
            ->assertJsonPath('0.location.lat', 3.139);
    }

    public function test_position_is_hidden_when_the_trip_is_not_running(): void
    {
        [$parentUser, , $trip] = $this->busOnTheRoad();
        $trip->update(['status' => 'completed', 'ended_at' => now()]);

        $this->actingAs($parentUser)->getJson('/api/parent/trips')
            ->assertOk()
            ->assertJsonPath('0.status', 'completed')
            ->assertJsonPath('0.location', null);
    }

    public function test_a_child_who_no_longer_rides_is_not_tracked(): void
    {
        [$parentUser, $child] = $this->busOnTheRoad();
        $child->update(['enrollment_status' => 'withdrawn']);

        $this->actingAs($parentUser)->getJson('/api/parent/trips')->assertOk()->assertExactJson([]);
    }

    /** UTC's day turns over at 8am in Malaysia, in the middle of the morning run. */
    public function test_a_morning_trip_stays_todays_trip_across_8am_malaysia_time(): void
    {
        $this->travelTo('2026-03-02 23:30:00'); // 7:30am on 3 March in Malaysia
        [$parentUser, , $trip, $driver] = $this->busOnTheRoad();

        $this->travelTo('2026-03-03 00:30:00'); // 8:30am the same morning

        $this->actingAs($parentUser)->getJson('/api/parent/trips')->assertJsonPath('0.id', $trip->id);
        $this->actingAs($driver->user)->getJson('/api/driver/trips/today')->assertOk();
        $this->assertSame(1, Trip::where('route_id', $trip->route_id)->where('direction', 'pickup')->count());

        $this->travelTo('2026-03-03 16:30:00'); // after midnight in Malaysia

        $this->actingAs($parentUser)->getJson('/api/parent/trips')->assertExactJson([]);
    }

    public function test_only_parents_can_ask(): void
    {
        [$driverUser] = $this->createDriver($this->createTenant());

        $this->actingAs($driverUser)->getJson('/api/parent/trips')->assertStatus(403);
    }
}
