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
        // 26 is this year; anything later can only be last century.
        $this->assertSame('2026-01-01', MalaysianIc::parse('260101011111', Carbon::parse('2026-12-08'))['date_of_birth']->toDateString());
        $this->assertSame('1927-01-01', MalaysianIc::parse('270101011111', Carbon::parse('2026-12-08'))['date_of_birth']->toDateString());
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
