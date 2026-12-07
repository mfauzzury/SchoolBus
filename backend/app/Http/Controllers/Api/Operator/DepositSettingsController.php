<?php

namespace App\Http\Controllers\Api\Operator;

use App\Http\Controllers\Controller;
use App\Models\BusOperator;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** The operator's sign-up deposit: on/off, one amount, and a note parents see before paying. */
class DepositSettingsController extends Controller
{
    public function show(Request $request)
    {
        return $this->payload($request->user()->busOperator);
    }

    public function update(Request $request)
    {
        $operator = $request->user()->busOperator;

        $data = $request->validate([
            'deposit_enabled' => 'required|boolean',
            'deposit_amount' => 'nullable|numeric|min:1|max:99999',
            'deposit_note' => 'nullable|string|max:1000',
        ]);

        if ($data['deposit_enabled']) {
            if (! $operator->hasBillplz()) {
                throw ValidationException::withMessages([
                    'deposit_enabled' => 'Online payment is not set up for your company yet. Please contact BasSekolah.my.',
                ]);
            }

            if (empty($data['deposit_amount'])) {
                throw ValidationException::withMessages([
                    'deposit_amount' => 'Enter the deposit amount.',
                ]);
            }
        }

        $operator->update([
            'deposit_enabled' => $data['deposit_enabled'],
            'deposit_amount' => $data['deposit_amount'] ?? $operator->deposit_amount,
            'deposit_note' => filled($data['deposit_note'] ?? null) ? trim($data['deposit_note']) : null,
        ]);

        return $this->payload($operator->fresh());
    }

    private function payload(BusOperator $operator): array
    {
        return [
            'deposit_enabled' => (bool) $operator->deposit_enabled,
            'deposit_amount' => $operator->deposit_amount,
            'deposit_note' => $operator->deposit_note,
            // Lets the screen explain why the switch can't be turned on yet.
            'online_payment_ready' => $operator->hasBillplz(),
        ];
    }
}
