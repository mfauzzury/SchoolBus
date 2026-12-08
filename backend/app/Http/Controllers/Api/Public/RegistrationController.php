<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Models\BusOperator;
use App\Models\ParentProfile;
use App\Models\StudentApplication;
use App\Models\TermAcceptance;
use App\Models\User;
use App\Services\StudentApplicationIntake;
use App\Support\EmailOtp;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class RegistrationController extends Controller
{
    public function show(string $operatorCode)
    {
        $tenant = BusOperator::where('operator_code', $operatorCode)->firstOrFail();

        // A suspended operator is not taking new sign-ups: behave as if the code doesn't exist.
        abort_if($tenant->isSuspended(), 404);

        return response()->json([
            'company_name' => $tenant->company_name,
            'logo_url' => $tenant->logo_url,
            // So the "your children" step can say up front what a deposit costs per child.
            'deposit_required' => $tenant->requiresDeposit(),
            'deposit_amount' => $tenant->requiresDeposit() ? $tenant->deposit_amount : null,
            'deposit_note' => $tenant->requiresDeposit() ? $tenant->deposit_note : null,
            // The schools a child can be put down for: the ones this operator's routes go to.
            'schools' => $tenant->schoolOptions(),
            // The operator's own terms & consent, accepted before the account is made.
            'terms' => ($terms = $tenant->activeTerms()) ? [
                'id' => $terms->id,
                'title' => $terms->title,
                'sections' => $terms->sections,
                'consents' => $terms->consents,
            ] : null,
        ]);
    }

    public function store(Request $request, string $operatorCode, EmailOtp $otp, StudentApplicationIntake $intake)
    {
        $tenant = BusOperator::where('operator_code', $operatorCode)->firstOrFail();

        // A suspended operator is not taking new sign-ups: behave as if the code doesn't exist.
        abort_if($tenant->isSuspended(), 404);

        $data = $request->validate([
            'full_name' => 'required|string|max:255',
            'relationship' => ['nullable', Rule::in(['father', 'mother', 'guardian'])],
            'gender' => ['nullable', Rule::in(['male', 'female'])],
            'phone' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'email_token' => 'nullable|string|max:255',
            'address_line1' => 'nullable|string|max:255',
            'address_line2' => 'nullable|string|max:255',
            'city' => 'nullable|string|max:255',
            'state' => ['nullable', Rule::in(BusOperator::STATES)],
            'postcode' => 'nullable|string|max:20',
            'emergency_contact_name' => 'nullable|string|max:255',
            'emergency_contact_relationship' => 'nullable|string|max:255',
            'emergency_contact_phone' => 'nullable|string|max:255',
            'password' => ['required', 'string', Password::min(8)->letters()->numbers()],
            // The children being enrolled; each becomes an application for the operator to review.
            'children' => 'nullable|array|max:10',
            // Only used when the operator has terms switched on (checked below).
            'terms_id' => 'nullable|integer',
            'terms_consents' => 'nullable|array',
            'terms_consents.*' => 'integer',
            ...StudentApplicationIntake::rules($tenant, 'children.*.'),
        ], ['email.unique' => 'taken']);

        // The email must have been proven with a one-time code, by this browser.
        if (! $otp->isVerified(EmailOtp::REGISTRATION, $data['email'], $data['email_token'] ?? null)) {
            throw ValidationException::withMessages(['email' => ['unverified']]);
        }

        // The operator's terms must be accepted in full, before anything is created.
        $terms = $tenant->activeTerms();

        if ($terms) {
            if (! isset($data['terms_id'])) {
                throw ValidationException::withMessages(['terms_id' => ['required']]);
            }

            if ((int) $data['terms_id'] !== $terms->id) {
                throw ValidationException::withMessages(['terms_id' => ['outdated']]);
            }

            $ticked = collect($data['terms_consents'] ?? [])->map(fn ($i) => (int) $i)->all();
            $consents = collect($terms->consents)->values();

            if ($consents->contains(fn ($consent, $index) => $consent['required'] && ! in_array($index, $ticked, true))) {
                throw ValidationException::withMessages(['terms_consents' => ['required']]);
            }
        }

        $applications = [];

        $user = DB::transaction(function () use ($request, $tenant, $data, $intake, $terms, &$applications) {
            $user = User::create([
                'tenant_id' => $tenant->id,
                'name' => $data['full_name'],
                'email' => $data['email'],
                'password' => $data['password'],
            ]);
            $user->assignRole('parent');

            $profile = ParentProfile::create([
                'tenant_id' => $tenant->id,
                'user_id' => $user->id,
                'full_name' => $data['full_name'],
                'relationship' => $data['relationship'] ?? null,
                'gender' => $data['gender'] ?? null,
                'phone' => $data['phone'],
                'email' => $data['email'],
                'address_line1' => $data['address_line1'] ?? null,
                'address_line2' => $data['address_line2'] ?? null,
                'city' => $data['city'] ?? null,
                'state' => $data['state'] ?? null,
                'postcode' => $data['postcode'] ?? null,
                'emergency_contact_name' => $data['emergency_contact_name'] ?? null,
                'emergency_contact_relationship' => $data['emergency_contact_relationship'] ?? null,
                'emergency_contact_phone' => $data['emergency_contact_phone'] ?? null,
            ]);

            if ($terms) {
                // What was shown and what was ticked, kept as it was at this moment.
                $ticked = collect($data['terms_consents'] ?? [])->map(fn ($i) => (int) $i)->all();

                TermAcceptance::create([
                    'tenant_id' => $tenant->id,
                    'parent_id' => $profile->id,
                    'operator_term_id' => $terms->id,
                    'accepted_at' => now(),
                    'ip_address' => $request->ip(),
                    'user_agent' => Str::limit((string) $request->userAgent(), 255, ''),
                    'consents' => collect($terms->consents)->values()->map(fn ($consent, $index) => [
                        'label' => $consent['label'],
                        'required' => (bool) $consent['required'],
                        'accepted' => in_array($index, $ticked, true),
                    ])->all(),
                ]);
            }

            // Created with the account, so a bad child (or no account) never leaves half of it behind.
            foreach ($data['children'] ?? [] as $child) {
                $applications[] = $intake->submit($profile, $tenant, $child, announce: false);
            }

            return $user;
        });

        $otp->forget(EmailOtp::REGISTRATION, $data['email']);

        // Now that the account exists for good, tell the operator about the children who need no deposit.
        foreach ($applications as $application) {
            $intake->announce($application);
        }

        Auth::login($user);
        $request->session()->regenerate();

        return response()->json([
            'message' => 'Registered',
            // The parent still has deposits to pay; the app takes them straight to the payment page.
            'deposit_due' => collect($applications)->contains(fn (StudentApplication $a) => $a->depositIsUnpaid()),
        ], 201);
    }
}
