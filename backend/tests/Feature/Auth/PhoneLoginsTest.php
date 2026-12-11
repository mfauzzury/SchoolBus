<?php

namespace Tests\Feature\Auth;

use App\Support\EmailOtp;
use App\Support\PhoneLogins;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

/**
 * Driver and parent apps stay logged in with a token. These are the ways a phone
 * gets logged out: left unused, the driver removed, a new PIN, a new password.
 */
class PhoneLoginsTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    private function meWith(string $token): TestResponse
    {
        // Each call must be judged on the token alone, not on the user resolved last time.
        $this->app['auth']->forgetGuards();

        return $this->withHeader('Authorization', "Bearer {$token}")->getJson('/api/me');
    }

    public function test_a_phone_in_use_stays_logged_in(): void
    {
        [$user] = $this->createParent($this->createTenant());
        $token = $user->createToken('parent-app')->plainTextToken;

        $this->travel(80)->days();
        $this->meWith($token)->assertOk();

        // Used on day 80, so it is good until day 170.
        $this->travel(80)->days();
        $this->meWith($token)->assertOk();
    }

    public function test_a_phone_unused_for_90_days_is_logged_out(): void
    {
        [$user] = $this->createParent($this->createTenant());
        $token = $user->createToken('parent-app')->plainTextToken;
        $this->meWith($token)->assertOk();

        $this->travel(PhoneLogins::IDLE_DAYS + 1)->days();

        $this->meWith($token)->assertUnauthorized();
    }

    public function test_the_nightly_clean_up_removes_only_unused_logins(): void
    {
        [$user] = $this->createParent($this->createTenant());
        $old = $user->createToken('old-phone');
        $this->travel(PhoneLogins::IDLE_DAYS + 1)->days();
        $new = $user->createToken('new-phone');

        $this->artisan('phone-logins:prune')->assertSuccessful();

        $this->assertNull(PersonalAccessToken::find($old->accessToken->id));
        $this->assertNotNull(PersonalAccessToken::find($new->accessToken->id));
    }

    public function test_deleting_a_driver_logs_their_phone_out(): void
    {
        $tenant = $this->createTenant();
        $admin = $this->createOperatorAdmin($tenant);
        [$driver, $staff] = $this->createDriver($tenant);
        $token = $driver->createToken('driver-app')->plainTextToken;

        $this->actingAs($admin)->deleteJson("/api/operator/staff/{$staff->id}")->assertNoContent();

        $this->meWith($token)->assertUnauthorized();
    }

    public function test_making_a_driver_inactive_logs_them_out_and_keeps_them_out(): void
    {
        $tenant = $this->createTenant(['operator_code' => '91010']);
        $admin = $this->createOperatorAdmin($tenant);
        [$driver, $staff] = $this->createDriver($tenant, ['password' => '1234'], ['phone' => '0123456789']);
        $token = $driver->createToken('driver-app')->plainTextToken;

        $this->actingAs($admin)->putJson("/api/operator/staff/{$staff->id}", ['status' => 'inactive'])->assertOk();

        $this->meWith($token)->assertUnauthorized();

        $this->postJson('/api/driver/login', ['operator_code' => '91010', 'phone' => '0123456789', 'pin' => '1234'])
            ->assertStatus(422);
    }

    public function test_moving_a_driver_to_conductor_logs_them_out(): void
    {
        $tenant = $this->createTenant();
        $admin = $this->createOperatorAdmin($tenant);
        [$driver, $staff] = $this->createDriver($tenant);
        $token = $driver->createToken('driver-app')->plainTextToken;

        $this->actingAs($admin)->putJson("/api/operator/staff/{$staff->id}", ['role' => 'conductor'])->assertOk();

        $this->meWith($token)->assertUnauthorized();
    }

    public function test_editing_other_driver_details_keeps_them_logged_in(): void
    {
        $tenant = $this->createTenant();
        $admin = $this->createOperatorAdmin($tenant);
        [$driver, $staff] = $this->createDriver($tenant);
        $token = $driver->createToken('driver-app')->plainTextToken;

        $this->actingAs($admin)->putJson("/api/operator/staff/{$staff->id}", ['phone' => '0199999999'])->assertOk();

        $this->meWith($token)->assertOk();
    }

    public function test_a_new_pin_logs_the_old_phone_out(): void
    {
        $tenant = $this->createTenant();
        $admin = $this->createOperatorAdmin($tenant);
        [$driver, $staff] = $this->createDriver($tenant);
        $token = $driver->createToken('driver-app')->plainTextToken;

        $this->actingAs($admin)->postJson("/api/operator/staff/{$staff->id}/login", ['pin' => '5678'])->assertOk();

        $this->meWith($token)->assertUnauthorized();
    }

    public function test_resetting_a_forgotten_password_logs_every_phone_out(): void
    {
        [$user] = $this->createParent($this->createTenant(), ['email' => 'parent@test.com']);
        $token = $user->createToken('parent-app')->plainTextToken;

        $this->fromFrontend()->postJson('/api/forgot-password/reset', [
            'email' => 'parent@test.com',
            'email_token' => $this->verifyEmail('parent@test.com', EmailOtp::PASSWORD_RESET),
            'password' => 'newpass123',
        ])->assertOk();

        $this->meWith($token)->assertUnauthorized();
    }

    public function test_changing_the_password_logs_out_other_phones_but_not_this_one(): void
    {
        [$user] = $this->createParent($this->createTenant(), ['password' => 'oldpass123']);
        $thisPhone = $user->createToken('this-phone')->plainTextToken;
        $otherPhone = $user->createToken('other-phone')->plainTextToken;

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$thisPhone}")->putJson('/api/parent/profile/password', [
            'current_password' => 'oldpass123',
            'password' => 'newpass123',
            'password_confirmation' => 'newpass123',
        ])->assertOk();

        $this->meWith($thisPhone)->assertOk();
        $this->meWith($otherPhone)->assertUnauthorized();
    }
}
