<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Parents are no longer asked for their IC when they register; the ones who gave it keep it. */
    public function up(): void
    {
        Schema::table('parents', function (Blueprint $table) {
            $table->string('ic_number')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Parents without an IC get an empty one so the column can be required again.
        \Illuminate\Support\Facades\DB::table('parents')->whereNull('ic_number')->update(['ic_number' => '']);

        Schema::table('parents', function (Blueprint $table) {
            $table->string('ic_number')->nullable(false)->change();
        });
    }
};
