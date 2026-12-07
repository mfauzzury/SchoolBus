<?php

namespace App\Http\Controllers\Api\ParentPortal;

use App\Enums\BillingPeriod;
use App\Http\Controllers\Concerns\GeneratesReceipts;
use App\Http\Controllers\Controller;
use App\Models\StudentApplication;
use App\Services\Notifier;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StudentApplicationController extends Controller
{
    use GeneratesReceipts;

    public function index(Request $request)
    {
        return $request->user()->parentProfile
            ->studentApplications()
            ->latest()
            ->get();
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'full_name' => 'required|string|max:255',
            'date_of_birth' => 'required|date|before:today',
            'school_name' => 'required|string|max:255',
            'package_type' => ['required', Rule::in(['one_way', 'return'])],
            'parent_note' => 'nullable|string|max:1000',
        ]);

        $parent = $request->user()->parentProfile;
        $operator = $request->user()->busOperator;
        $needsDeposit = $operator->requiresDeposit();

        $application = $parent->studentApplications()->create([
            ...$data,
            // Billing is monthly-only for now; the column is kept for paying ahead later.
            'billing_period' => BillingPeriod::Monthly,
            'status' => 'pending',
            // What the parent is asked to pay is fixed now, so a later settings change doesn't move it.
            'deposit_status' => $needsDeposit ? 'unpaid' : null,
            'deposit_amount' => $needsDeposit ? $operator->deposit_amount : null,
            'deposit_note' => $needsDeposit ? $operator->deposit_note : null,
        ]);

        // With a deposit, the operator hears about it once the deposit is paid (see PaymentAttemptSettler).
        if (! $needsDeposit) {
            app(Notifier::class)->applicationReceived($application);
        }

        return response()->json($application, 201);
    }

    /** The receipt for a deposit the parent paid on their own application. */
    public function depositReceipt(Request $request, StudentApplication $studentApplication)
    {
        abort_unless($studentApplication->parent_id === $request->user()->parentProfile->id, 404);

        return $this->depositReceiptResponse($studentApplication);
    }
}
