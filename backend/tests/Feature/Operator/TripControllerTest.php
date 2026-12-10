<?php

namespace Tests\Feature\Operator;

use App\Models\BoardingEvent;
use App\Models\BusOperator;
use App\Models\Route;
use App\Models\Student;
use App\Models\Trip;
use App\Models\TripLocation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

class TripControllerTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    private function trip(BusOperator $tenant, string $status = 'active'): Trip
    {
        [, $driver] = $this->createDriver($tenant);
        $route = Route::factory()->create(['tenant_id' => $tenant->id, 'driver_id' => $driver->id]);
        $trip = Trip::create(['tenant_id' => $tenant->id, 'route_id' => $route->id, 'staff_id' => $driver->id, 'direction' => 'pickup', 'status' => $status]);
        TripLocation::create(['tenant_id' => $tenant->id, 'trip_id' => $trip->id, 'lat' => 3.139, 'lng' => 101.6869, 'recorded_at' => now()]);

        return $trip;
    }

    public function test_operator_sees_every_bus_with_how_many_are_on_board(): void
    {
        $tenant = $this->createTenant();
        $trip = $this->trip($tenant);
        $this->trip($tenant);
        [, $parent] = $this->createParent($tenant);
        $children = Student::factory()->count(2)->create(['tenant_id' => $tenant->id, 'parent_id' => $parent->id, 'route_id' => $trip->route_id]);
        BoardingEvent::create(['tenant_id' => $tenant->id, 'trip_id' => $trip->id, 'student_id' => $children[0]->id, 'event_type' => 'boarded', 'recorded_at' => now(), 'recorded_by_staff_id' => $trip->staff_id]);

        $response = $this->actingAs($this->createOperatorAdmin($tenant))->getJson('/api/operator/trips')
            ->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.location.lat', 3.139)
            ->assertJsonCount(2, '0.students');

        $this->assertCount(1, collect($response->json('0.students'))->whereNotNull('boarded_at'));
    }

    public function test_office_staff_can_see_it_and_a_finished_bus_is_no_longer_placed(): void
    {
        $tenant = $this->createTenant();
        $this->trip($tenant, 'completed');

        $this->actingAs($this->createOperatorStaff($tenant))->getJson('/api/operator/trips')
            ->assertOk()
            ->assertJsonPath('0.status', 'completed')
            ->assertJsonPath('0.location', null);
    }

    public function test_one_operator_never_sees_anothers_buses(): void
    {
        $this->trip($this->createTenant());

        $this->actingAs($this->createOperatorAdmin($this->createTenant()))->getJson('/api/operator/trips')
            ->assertOk()
            ->assertExactJson([]);
    }

    public function test_parents_and_drivers_cannot_see_the_whole_fleet(): void
    {
        $tenant = $this->createTenant();
        [$parentUser] = $this->createParent($tenant);
        [$driverUser] = $this->createDriver($tenant);

        $this->actingAs($parentUser)->getJson('/api/operator/trips')->assertStatus(403);
        $this->actingAs($driverUser)->getJson('/api/operator/trips')->assertStatus(403);
    }
}
