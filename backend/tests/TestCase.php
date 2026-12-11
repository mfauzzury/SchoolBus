<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Sanctum's EnsureFrontendRequestsAreStateful only starts the session
     * (needed by /api/login, /api/logout, and the public registration
     * endpoints) for requests carrying an Origin/Referer that matches
     * SANCTUM_STATEFUL_DOMAINS. The test client sends neither by default.
     */
    /**
     * The next requests come from someone else's browser. The test client keeps one
     * session for the whole test, so after a sign-up (which logs that person in) the
     * session still carries their password stamp; Sanctum would then log out whoever
     * actingAs() puts in, as it would for a password changed elsewhere.
     */
    protected function inNewBrowser(): static
    {
        $this->flushSession();
        $this->app['auth']->forgetGuards();

        return $this;
    }

    protected function fromFrontend(): static
    {
        return $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ]);
    }
}
