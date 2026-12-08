<?php

namespace Tests\Feature\Public;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

/** The parent's address: the state (negeri) is picked from the list of Malaysian states. */
class ParentAddressTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    private function register(array $address)
    {
        $this->ensureRole('parent');
        $this->createTenant(['operator_code' => '10000']);

        return $this->fromFrontend()->postJson('/api/register/10000', [
            'full_name' => 'Aminah',
            'phone' => '0123456789',
            'email' => 'aminah@example.test',
            'password' => 'password123',
            'email_token' => $this->verifyEmail('aminah@example.test'),
            ...$address,
        ]);
    }

    public function test_the_state_and_town_are_saved_at_signup(): void
    {
        $this->register(['postcode' => '40000', 'state' => 'Selangor', 'city' => 'Shah Alam'])->assertCreated();

        $profile = User::where('email', 'aminah@example.test')->firstOrFail()->parentProfile;
        $this->assertSame('Selangor', $profile->state);
        $this->assertSame('Shah Alam', $profile->city);
    }

    public function test_the_address_is_still_optional(): void
    {
        $this->register([])->assertCreated();

        $this->assertNull(User::where('email', 'aminah@example.test')->firstOrFail()->parentProfile->state);
    }

    public function test_a_state_that_is_not_in_the_list_is_refused(): void
    {
        $this->register(['state' => 'Narnia'])->assertStatus(422)->assertJsonValidationErrors(['state']);
        $this->assertNull(User::where('email', 'aminah@example.test')->first());
    }

    public function test_a_parent_can_change_their_state_and_town_in_the_profile(): void
    {
        $tenant = $this->createTenant();
        [$user, $profile] = $this->createParent($tenant);

        $this->actingAs($user)->putJson('/api/parent/profile', [
            'full_name' => $profile->full_name,
            'phone' => $profile->phone,
            'email' => $profile->email,
            'postcode' => '80000',
            'state' => 'Johor',
            'city' => 'Johor Bahru',
        ])->assertOk();

        $this->assertSame('Johor', $profile->fresh()->state);
        $this->assertSame('Johor Bahru', $profile->fresh()->city);

        $this->actingAs($user)->putJson('/api/parent/profile', [
            'full_name' => $profile->full_name, 'phone' => $profile->phone, 'email' => $profile->email, 'state' => 'Narnia',
        ])->assertStatus(422)->assertJsonValidationErrors(['state']);
    }
}
