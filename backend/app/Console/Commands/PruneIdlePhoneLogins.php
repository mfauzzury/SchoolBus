<?php

namespace App\Console\Commands;

use App\Support\PhoneLogins;
use Illuminate\Console\Command;

/**
 * Removes driver and parent app logins that were already refused for being unused
 * too long (see PhoneLogins), so they do not pile up.
 */
class PruneIdlePhoneLogins extends Command
{
    protected $signature = 'phone-logins:prune';

    protected $description = 'Delete driver and parent app logins unused for '.PhoneLogins::IDLE_DAYS.' days';

    public function handle(): int
    {
        $count = PhoneLogins::stale()->delete();

        $this->info("Removed {$count} unused phone login(s).");

        return self::SUCCESS;
    }
}
