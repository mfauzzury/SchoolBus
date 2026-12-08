<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Two changes that arrive together with "add your children when you register":
     *
     * 1. A child has an IC / MyKid / birth-certificate number and a sex, asked on the
     *    application and carried over to the student when it is approved. Nullable
     *    because applications and students that already exist never had them.
     * 2. One Billplz payment can now cover the deposits of several children, so the
     *    single `student_application_id` on a checkout becomes a pivot table.
     */
    public function up(): void
    {
        Schema::table('student_applications', function (Blueprint $table) {
            $table->string('ic_number')->nullable();
            $table->string('gender')->nullable();
        });

        Schema::table('students', function (Blueprint $table) {
            $table->string('ic_number')->nullable()->after('date_of_birth');
        });

        Schema::create('payment_attempt_student_application', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_attempt_id')->constrained()->cascadeOnDelete();
            $table->foreignId('student_application_id')->constrained()->cascadeOnDelete();
            $table->decimal('amount', 10, 2);
            $table->unique(['payment_attempt_id', 'student_application_id'], 'attempt_application_unique');
        });

        // Checkouts opened for a single deposit keep working.
        DB::table('payment_attempts')
            ->whereNotNull('student_application_id')
            ->orderBy('id')
            ->each(fn ($attempt) => DB::table('payment_attempt_student_application')->insert([
                'payment_attempt_id' => $attempt->id,
                'student_application_id' => $attempt->student_application_id,
                'amount' => $attempt->amount,
            ]));

        Schema::table('payment_attempts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('student_application_id');
        });
    }

    public function down(): void
    {
        Schema::table('payment_attempts', function (Blueprint $table) {
            $table->foreignId('student_application_id')->nullable()->constrained('student_applications')->cascadeOnDelete();
        });

        // Only one application can be kept per checkout; the first is the closest match.
        DB::table('payment_attempt_student_application')
            ->orderBy('id')
            ->each(fn ($row) => DB::table('payment_attempts')
                ->where('id', $row->payment_attempt_id)
                ->whereNull('student_application_id')
                ->update(['student_application_id' => $row->student_application_id]));

        Schema::dropIfExists('payment_attempt_student_application');

        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn('ic_number');
        });

        Schema::table('student_applications', function (Blueprint $table) {
            $table->dropColumn(['ic_number', 'gender']);
        });
    }
};
