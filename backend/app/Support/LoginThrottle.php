<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * Counts wrong passwords for one email address, so a password cannot be guessed
 * by trying again and again. Only failures count: someone who types their password
 * right is never held back by it.
 *
 * Two counters:
 *  - per email + network address: 5 wrong tries, then wait a minute. This is what
 *    a person who mistyped meets, and it clears when they get it right.
 *  - per email from anywhere: 20 wrong tries in an hour, then that account waits
 *    out the hour. Guessing from many network addresses gains nothing. It does let
 *    a stranger hold one account up for an hour, which is a fair price for not
 *    letting its password be guessed.
 */
class LoginThrottle
{
    public const TRIES_PER_MINUTE = 5;

    public const TRIES_PER_HOUR = 20;

    public function __construct(private Request $request, private string $email) {}

    public static function for(Request $request, string $email): self
    {
        return new self($request, $email);
    }

    /** Seconds until another try is allowed, or 0 when one is allowed now. */
    public function waitSeconds(): int
    {
        $waits = [0];

        if (RateLimiter::tooManyAttempts($this->nearKey(), self::TRIES_PER_MINUTE)) {
            $waits[] = RateLimiter::availableIn($this->nearKey());
        }

        if (RateLimiter::tooManyAttempts($this->accountKey(), self::TRIES_PER_HOUR)) {
            $waits[] = RateLimiter::availableIn($this->accountKey());
        }

        return max($waits);
    }

    public function failed(): void
    {
        RateLimiter::hit($this->nearKey(), 60);
        RateLimiter::hit($this->accountKey(), 3600);
    }

    /** Right password: this person's mistypes are forgiven. The hourly count stays. */
    public function succeeded(): void
    {
        RateLimiter::clear($this->nearKey());
    }

    /** The 429 answer the login pages turn into "too many tries, wait N minutes". */
    public function tooManyResponse(int $wait)
    {
        return response()->json([
            'message' => 'Too many tries. Please wait and try again.',
            'code' => 'too_many_tries',
            'retry_after' => $wait,
        ], 429)->header('Retry-After', (string) $wait);
    }

    private function nearKey(): string
    {
        return 'login:'.sha1($this->normalisedEmail()).':'.$this->request->ip();
    }

    private function accountKey(): string
    {
        return 'login-account:'.sha1($this->normalisedEmail());
    }

    private function normalisedEmail(): string
    {
        return Str::lower(trim($this->email));
    }
}
