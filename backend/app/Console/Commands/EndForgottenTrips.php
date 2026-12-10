<?php

namespace App\Console\Commands;

use App\Models\Trip;
use Illuminate\Console\Command;

/**
 * For the trips whose phone went quiet (flat battery, app closed) before the
 * driver ended them: they would otherwise show as running all day.
 */
class EndForgottenTrips extends Command
{
    protected $signature = 'trips:end-forgotten';

    protected $description = 'End trips still running long after any school run would be over';

    public function handle(): int
    {
        $trips = Trip::forgotten()->get();
        $trips->each->endAsForgotten();

        $this->info("Ended {$trips->count()} forgotten trip(s).");

        return self::SUCCESS;
    }
}
