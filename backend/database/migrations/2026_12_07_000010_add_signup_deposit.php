<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Optional sign-up deposit. The operator switches it on and sets one amount;
     * each application snapshots the amount/note at apply time so later setting
     * changes never alter what a parent was asked to pay. The deposit lives on
     * the application (the student doesn't exist yet, so it can't be an invoice).
     */
    public function up(): void
    {
        Schema::table('bus_operators', function (Blueprint $table) {
            $table->boolean('deposit_enabled')->default(false);
            $table->decimal('deposit_amount', 10, 2)->nullable();
            $table->text('deposit_note')->nullable();
        });

        Schema::table('student_applications', function (Blueprint $table) {
            $table->text('parent_note')->nullable();
            // null = no deposit; unpaid | paid | refund_due | refunded
            $table->string('deposit_status')->nullable();
            $table->decimal('deposit_amount', 10, 2)->nullable();
            $table->text('deposit_note')->nullable();
            $table->timestamp('deposit_paid_at')->nullable();
            $table->string('deposit_reference')->nullable();
        });

        Schema::table('payment_attempts', function (Blueprint $table) {
            $table->foreignId('student_application_id')->nullable()->constrained('student_applications')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('payment_attempts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('student_application_id');
        });

        Schema::table('student_applications', function (Blueprint $table) {
            $table->dropColumn([
                'parent_note', 'deposit_status', 'deposit_amount',
                'deposit_note', 'deposit_paid_at', 'deposit_reference',
            ]);
        });

        Schema::table('bus_operators', function (Blueprint $table) {
            $table->dropColumn(['deposit_enabled', 'deposit_amount', 'deposit_note']);
        });
    }
};
