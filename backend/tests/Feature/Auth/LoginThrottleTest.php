<?php

namespace Tests\Feature\Auth;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

class LoginThrottleTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    private function attempt(string $password, string $ip = '203.0.113.10', string $email = 'admin@test.com')
    {
        return $this->fromFrontend()
            ->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/login', ['email' => $email, 'password' => $password]);
    }

    public function test_five_wrong_passwords_then_even_the_right_one_must_wait(): void
    {
        $this->createOperatorAdmin($this->createTenant(), ['email' => 'admin@test.com', 'password' => 'password']);

        for ($i = 0; $i < 5; $i++) {
            $this->attempt('wrong')->assertStatus(422);
        }

        $this->attempt('password')
            ->assertStatus(429)
            ->assertJsonPath('code', 'too_many_tries')
            ->assertHeader('Retry-After');
        $this->assertGuest();
    }

    public function test_the_wait_is_over_after_a_minute(): void
    {
        $this->createOperatorAdmin($this->createTenant(), ['email' => 'admin@test.com', 'password' => 'password']);

        for ($i = 0; $i < 5; $i++) {
            $this->attempt('wrong');
        }

        $this->travel(61)->seconds();

        $this->attempt('password')->assertOk();
    }

    public function test_getting_it_right_forgives_earlier_mistypes(): void
    {
        $this->createOperatorAdmin($this->createTenant(), ['email' => 'admin@test.com', 'password' => 'password']);

        for ($i = 0; $i < 4; $i++) {
            $this->attempt('wrong');
        }
        $this->attempt('password')->assertOk();

        // A fresh allowance of five: the fourth wrong try is still an ordinary wrong password.
        for ($i = 0; $i < 4; $i++) {
            $this->attempt('wrong')->assertStatus(422);
        }
    }

    public function test_guessing_from_many_addresses_is_capped_per_account(): void
    {
        $this->createOperatorAdmin($this->createTenant(), ['email' => 'admin@test.com', 'password' => 'password']);

        for ($i = 1; $i <= 20; $i++) {
            $this->attempt('wrong', "198.51.100.{$i}")->assertStatus(422);
        }

        $this->attempt('password', '198.51.100.99')->assertStatus(429);
    }

    public function test_one_account_held_up_does_not_hold_up_another(): void
    {
        $tenant = $this->createTenant();
        $this->createOperatorAdmin($tenant, ['email' => 'admin@test.com', 'password' => 'password']);
        $this->createOperatorAdmin($tenant, ['email' => 'other@test.com', 'password' => 'password']);

        for ($i = 0; $i < 5; $i++) {
            $this->attempt('wrong');
        }

        $this->attempt('password', email: 'other@test.com')->assertOk();
    }

    public function test_the_parent_app_login_shares_the_same_count(): void
    {
        $this->createParent($this->createTenant(), ['email' => 'parent@test.com', 'password' => 'password']);

        for ($i = 0; $i < 5; $i++) {
            $this->attempt('wrong', email: 'parent@test.com')->assertStatus(422);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.10'])
            ->postJson('/api/parent/login', ['email' => 'parent@test.com', 'password' => 'password'])
            ->assertStatus(429);
    }

    public function test_behind_nginx_each_visitor_is_counted_on_their_own(): void
    {
        $this->createOperatorAdmin($this->createTenant(), ['email' => 'admin@test.com', 'password' => 'password']);

        // Both arrive through nginx on this machine, which says who the real visitor is.
        $viaNginx = fn (string $visitor, string $password) => $this->fromFrontend()
            ->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])
            ->withHeader('X-Forwarded-For', $visitor)
            ->postJson('/api/login', ['email' => 'admin@test.com', 'password' => $password]);

        for ($i = 0; $i < 5; $i++) {
            $viaNginx('198.51.100.1', 'wrong');
        }
        $viaNginx('198.51.100.1', 'password')->assertStatus(429);

        $viaNginx('198.51.100.2', 'password')->assertOk();
    }

    public function test_only_a_trusted_proxy_may_name_the_visitor(): void
    {
        $this->createOperatorAdmin($this->createTenant(), ['email' => 'admin@test.com', 'password' => 'password']);

        for ($i = 0; $i < 5; $i++) {
            $this->attempt('wrong');
        }

        // Claiming to be someone else from an untrusted address changes nothing.
        $this->fromFrontend()
            ->withServerVariables(['REMOTE_ADDR' => '203.0.113.10'])
            ->withHeader('X-Forwarded-For', '198.51.100.7')
            ->postJson('/api/login', ['email' => 'admin@test.com', 'password' => 'password'])
            ->assertStatus(429);
    }
}
