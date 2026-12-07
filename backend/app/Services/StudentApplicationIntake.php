<?php

namespace App\Services;

use App\Enums\BillingPeriod;
use App\Models\BusOperator;
use App\Models\ParentProfile;
use App\Models\StudentApplication;
use App\Support\MalaysianIc;
use Illuminate\Validation\Rule;

/**
 * Turns what a parent typed about a child into an application. The one place that
 * decides whether a deposit is asked for, used both when the parent registers and
 * when they enrol another child later.
 */
class StudentApplicationIntake
{
    /**
     * Validation rules for one child. Pass a prefix such as "children.*." when
     * the child sits inside a list. Date of birth and sex are not asked: they are
     * read from the IC number (see MalaysianIc).
     *
     * @return array<string, mixed>
     */
    public static function rules(BusOperator $operator, string $prefix = ''): array
    {
        $schools = $operator->schoolOptions();

        return [
            $prefix.'full_name' => 'required|string|max:255',
            // The 12-digit IC or MyKid number.
            $prefix.'ic_number' => ['required', 'string', 'max:30', function (string $attribute, mixed $value, \Closure $fail) {
                if (MalaysianIc::parse($value) === null) {
                    $fail('Enter the 12-digit IC or MyKid number, for example 180304-01-1234.');
                }
            }],
            // Picked from the operator's schools; free text only when the operator has none set up yet.
            $prefix.'school_name' => array_values(array_filter(
                ['required', 'string', 'max:255', $schools === [] ? null : Rule::in($schools)],
            )),
            $prefix.'package_type' => ['required', Rule::in(['one_way', 'return'])],
        ];
    }

    /**
     * Save one application. With a deposit it waits as "unpaid" and the operator
     * hears nothing yet; the payment is what tells them (see PaymentAttemptSettler).
     *
     * @param  array<string, mixed>  $child  validated with self::rules(); the IC must already have passed
     * @param  bool  $announce  false when the caller is inside a transaction and will call announce() after it commits
     */
    public function submit(ParentProfile $parent, BusOperator $operator, array $child, ?string $note = null, bool $announce = true): StudentApplication
    {
        $needsDeposit = $operator->requiresDeposit();
        $ic = MalaysianIc::parse($child['ic_number']);

        $application = StudentApplication::create([
            'tenant_id' => $operator->id,
            'parent_id' => $parent->id,
            'full_name' => $child['full_name'],
            // Read from the IC, never taken from the client.
            'date_of_birth' => $ic['date_of_birth']->toDateString(),
            'ic_number' => $ic['number'],
            'gender' => $ic['gender'],
            'school_name' => $child['school_name'],
            'package_type' => $child['package_type'],
            // Billing is monthly-only for now; the column is kept for paying ahead later.
            'billing_period' => BillingPeriod::Monthly,
            'status' => 'pending',
            'parent_note' => filled($note) ? trim($note) : null,
            // What the parent is asked to pay is fixed now, so a later settings change doesn't move it.
            'deposit_status' => $needsDeposit ? 'unpaid' : null,
            'deposit_amount' => $needsDeposit ? $operator->deposit_amount : null,
            'deposit_note' => $needsDeposit ? $operator->deposit_note : null,
        ]);

        if ($announce) {
            $this->announce($application);
        }

        return $application;
    }

    /** Tell the operator an application is waiting, unless it is still waiting for its deposit. */
    public function announce(StudentApplication $application): void
    {
        if (! $application->depositIsUnpaid()) {
            app(Notifier::class)->applicationReceived($application);
        }
    }
}
