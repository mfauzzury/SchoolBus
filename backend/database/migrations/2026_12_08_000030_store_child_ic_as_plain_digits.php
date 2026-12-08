<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * A child's IC is kept as the plain 12 digits; the screens add the dashes.
     * Any already saved with dashes or spaces are tidied to match. Harmless to run twice.
     */
    public function up(): void
    {
        foreach (['student_applications', 'students'] as $table) {
            DB::table($table)
                ->whereNotNull('ic_number')
                ->where(fn ($q) => $q->where('ic_number', 'like', '%-%')->orWhere('ic_number', 'like', '% %'))
                ->orderBy('id')
                ->each(fn ($row) => DB::table($table)->where('id', $row->id)->update([
                    'ic_number' => preg_replace('/[\s-]+/', '', $row->ic_number),
                ]));
        }
    }

    public function down(): void
    {
        // The dashes are only decoration; there is nothing to put back.
    }
};
