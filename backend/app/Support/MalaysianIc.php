<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Reads a child's date of birth and sex out of a 12-digit IC or MyKid number
 * (YYMMDD-PB-###G): the first six digits are the birth date, and the last digit
 * is odd for a boy and even for a girl.
 */
class MalaysianIc
{
    /**
     * @return array{number: string, date_of_birth: Carbon, gender: 'male'|'female'}|null  null when it isn't a usable 12-digit number
     */
    public static function parse(?string $value, ?Carbon $today = null): ?array
    {
        $today ??= now();
        $digits = preg_replace('/[\s-]+/', '', (string) $value) ?? '';

        if (! preg_match('/^\d{12}$/', $digits)) {
            return null;
        }

        $yy = (int) substr($digits, 0, 2);
        $month = (int) substr($digits, 2, 2);
        $day = (int) substr($digits, 4, 2);

        // A school child was born this century; a two-digit year later than this year's belongs to the 1900s.
        $year = $yy > (int) $today->format('y') ? 1900 + $yy : 2000 + $yy;

        if (! checkdate($month, $day, $year)) {
            return null;
        }

        $dateOfBirth = Carbon::create($year, $month, $day)->startOfDay();

        if ($dateOfBirth->greaterThanOrEqualTo($today->copy()->startOfDay())) {
            return null;
        }

        return [
            // Stored as the plain 12 digits, no dashes: 180304011234. Screens add the dashes when showing it.
            'number' => $digits,
            'date_of_birth' => $dateOfBirth,
            'gender' => ((int) substr($digits, -1)) % 2 === 1 ? 'male' : 'female',
        ];
    }
}
