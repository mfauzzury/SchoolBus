<?php

namespace Tests\Unit;

use App\Support\MalaysianIc;
use Illuminate\Support\Carbon;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class MalaysianIcTest extends TestCase
{
    private function today(): Carbon
    {
        return Carbon::parse('2026-12-08');
    }

    public function test_it_reads_the_birth_date_and_sex_out_of_the_number(): void
    {
        $boy = MalaysianIc::parse('180304-01-1111', $this->today());
        $girl = MalaysianIc::parse('190506-02-1236', $this->today());

        $this->assertSame('2018-03-04', $boy['date_of_birth']->toDateString());
        $this->assertSame('male', $boy['gender']);
        $this->assertSame('2019-05-06', $girl['date_of_birth']->toDateString());
        $this->assertSame('female', $girl['gender']);
    }

    public function test_dashes_and_spaces_are_optional_and_the_number_is_kept_as_plain_digits(): void
    {
        foreach (['180304011111', '180304-01-1111', '180304 01 1111', ' 180304-01-1111 '] as $typed) {
            $this->assertSame('180304011111', MalaysianIc::parse($typed, $this->today())['number']);
        }
    }

    public function test_the_century_follows_this_year(): void
    {
        // In mid-2010, 09 is 2009 and 99 can only be 1999: a two-digit year later than this year's belongs to the 1900s.
        $today = Carbon::parse('2010-06-01');

        $this->assertSame('2009-12-31', MalaysianIc::parse('091231011111', $today)['date_of_birth']->toDateString());
        $this->assertSame('1999-12-31', MalaysianIc::parse('991231011111', $today)['date_of_birth']->toDateString());
        // And in 2026 the same 99 is a 27-year-old, which no child on the bus is.
        $this->assertSame('too_old', MalaysianIc::problem('991231011111', Carbon::parse('2026-12-08')));
    }

    #[DataProvider('problems')]
    public function test_it_says_what_is_wrong(string $value, string $problem): void
    {
        $this->assertSame($problem, MalaysianIc::problem($value, $this->today()));
        $this->assertNull(MalaysianIc::parse($value, $this->today()));
    }

    /** @return array<string, array{0: string, 1: string}> */
    public static function problems(): array
    {
        return [
            'not 12 digits' => ['18030401111', 'format'],
            'a birth certificate number' => ['MK-998877', 'format'],
            'month 13' => ['181301011111', 'date'],
            'day 32' => ['180132011111', 'date'],
            'day that does not exist' => ['180230011111', 'date'],
            '29 Feb in a non-leap year' => ['190229011111', 'date'],
            'born tomorrow' => ['261209011111', 'future'],
            'born in 1927, almost 100' => ['271231011111', 'too_old'],
            'born in 1995' => ['950101011111', 'too_old'],
            'place 00' => ['180304001111', 'place'],
        ];
    }

    public function test_a_child_of_exactly_the_oldest_age_is_still_allowed(): void
    {
        // 25 years old today (born 8 Dec 2001), but 26 once tomorrow's birthday passes.
        $this->assertNull(MalaysianIc::problem('011208011111', $this->today()));
        $this->assertSame('too_old', MalaysianIc::problem('001207011111', $this->today()));
    }

    #[DataProvider('unusable')]
    public function test_it_refuses_what_is_not_a_usable_number(?string $value): void
    {
        $this->assertNull(MalaysianIc::parse($value, $this->today()));
    }

    /** @return array<string, array{0: string|null}> */
    public static function unusable(): array
    {
        return [
            'empty' => [''],
            'missing' => [null],
            'a birth certificate number' => ['MK-998877'],
            'too short' => ['18030401111'],
            'too long' => ['1803040111111'],
            'letters' => ['18030401111a'],
            'month 13' => ['181301011111'],
            'day that does not exist' => ['180230011111'],
            '29 Feb in a non-leap year' => ['190229011111'],
            'born today' => ['261208011111'],
            'born in the future' => ['261209011111'],
        ];
    }
}
