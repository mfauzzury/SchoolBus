<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * The driver and parent apps stay logged in with a token instead of a browser session.
 * A token that has not been used for a while is no longer accepted: a phone that was
 * lost, sold or handed back stops working on its own, while a phone in daily use is
 * never logged out.
 */
class PhoneLogins
{
    public const IDLE_DAYS = 90;

    public static function isFresh(PersonalAccessToken $token): bool
    {
        $lastSeen = $token->last_used_at ?? $token->created_at;

        return $lastSeen !== null && $lastSeen->gt(now()->subDays(self::IDLE_DAYS));
    }

    /** Tokens that can no longer be used, for the nightly clean-up. */
    public static function stale(): Builder
    {
        $cutoff = now()->subDays(self::IDLE_DAYS);

        return PersonalAccessToken::query()->where(fn (Builder $q) => $q
            ->where('last_used_at', '<', $cutoff)
            ->orWhere(fn (Builder $q) => $q->whereNull('last_used_at')->where('created_at', '<', $cutoff)));
    }
}
