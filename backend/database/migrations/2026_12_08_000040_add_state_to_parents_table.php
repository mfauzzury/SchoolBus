<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The parent's state (negeri), picked from a list; the town (bandar) already had its own column. */
    public function up(): void
    {
        Schema::table('parents', function (Blueprint $table) {
            $table->string('state', 50)->nullable()->after('city');
        });
    }

    public function down(): void
    {
        Schema::table('parents', function (Blueprint $table) {
            $table->dropColumn('state');
        });
    }
};
