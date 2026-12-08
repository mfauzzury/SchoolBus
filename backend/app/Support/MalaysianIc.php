<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Reads a child's date of birth and sex out of a 12-digit IC or MyKid number
 * (YYMMDD-PB-###G): the first six digits are the birth date, PB is the place of
 * birth, and the last digit is odd for a boy and even for a girl.
 */
class MalaysianIc
{
    /** Oldest a child on the bus can be (sixth form / college); an IC older than this is a typing mistake. */
    public const MAX_CHILD_AGE = 25;

    /**
     * What is wrong with this number, or null when it is a usable child's IC.
     *
     * @return 'format'|'date'|'future'|'too_old'|'place'|null
     */
    public static function problem(?string $value, ?Carbon $today = null): ?string
    {
        $today ??= now();
        $digits = self::digits($value);

        if (! preg_match('/^\d{12}$/', $digits)) {
            return 'format';
        }

        $born = self::dateOfBirth($digits, $today);

        if ($born === null) {
            return 'date';
        }

        if ($born->greaterThanOrEqualTo($today->copy()->startOfDay())) {
            return 'future';
        }

        if ($born->diffInYears($today) > self::MAX_CHILD_AGE) {
            return 'too_old';
        }

        // 00 is not a place of birth.
        return substr($digits, 6, 2) === '00' ? 'place' : null;
    }

    /**
     * @return array{number: string, date_of_birth: Carbon, gender: 'male'|'female'}|null  null when it isn't a usable child's number
     */
    public static function parse(?string $value, ?Carbon $today = null): ?array
    {
        if (self::problem($value, $today) !== null) {
            return null;
        }

        $digits = self::digits($value);

        return [
            // Stored as the plain 12 digits, no dashes: 180304011234. Screens add the dashes when showing it.
            'number' => $digits,
            'date_of_birth' => self::dateOfBirth($digits, $today ?? now()),
            'gender' => ((int) substr($digits, -1)) % 2 === 1 ? 'male' : 'female',
        ];
    }

    /** The message a parent sees for each kind of mistake. */
    public static function message(string $problem): string
    {
        return match ($problem) {
            'date' => 'The date of birth in this IC number does not exist. Please check the first 6 digits.',
            'future' => 'The date of birth in this IC number is in the future. Please check the first 6 digits.',
            'too_old' => 'This IC number gives an age over '.self::MAX_CHILD_AGE.'. Please check the first 6 digits.',
            'place' => 'The 7th and 8th digits of this IC number are not valid. Please check the number.',
            default => 'Enter the 12-digit IC or MyKid number, for example 180304-01-1234.',
        };
    }

    private static function digits(?string $value): string
    {
        return preg_replace('/[\s-]+/', '', (string) $value) ?? '';
    }

    private static function dateOfBirth(string $digits, Carbon $today): ?Carbon
    {
        $yy = (int) substr($digits, 0, 2);
        $month = (int) substr($digits, 2, 2);
        $day = (int) substr($digits, 4, 2);

        // A school child was born this century; a two-digit year later than this year's belongs to the 1900s.
        $year = $yy > (int) $today->format('y') ? 1900 + $yy : 2000 + $yy;

        return checkdate($month, $day, $year) ? Carbon::create($year, $month, $day)->startOfDay() : null;
    }
}
