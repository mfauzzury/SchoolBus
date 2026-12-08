<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Terms & consent an operator asks parents to accept when they sign up.
     * Each edit is a new, never-changed version; what a parent accepted is kept with them.
     */
    public function up(): void
    {
        Schema::table('bus_operators', function (Blueprint $table) {
            $table->boolean('terms_enabled')->default(false);
        });

        Schema::create('operator_terms', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('bus_operators')->cascadeOnDelete();
            $table->unsignedInteger('version');
            $table->string('title', 200);
            $table->json('sections');
            $table->json('consents');
            $table->timestamp('published_at');
            $table->timestamps();

            $table->unique(['tenant_id', 'version']);
        });

        Schema::create('term_acceptances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('bus_operators')->cascadeOnDelete();
            $table->foreignId('parent_id')->constrained('parents')->cascadeOnDelete();
            $table->foreignId('operator_term_id')->constrained('operator_terms')->cascadeOnDelete();
            $table->timestamp('accepted_at');
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            // What was ticked: [{label, required, accepted}] for every consent of that version.
            $table->json('consents');
            $table->timestamps();

            $table->unique(['parent_id', 'operator_term_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('term_acceptances');
        Schema::dropIfExists('operator_terms');

        Schema::table('bus_operators', function (Blueprint $table) {
            $table->dropColumn('terms_enabled');
        });
    }
};
