<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class BusOperator extends Model
{
    use HasFactory;

    protected $fillable = [
        'company_name',
        'operator_code',
        'contact_person',
        'contact_phone',
        'email',
        'bank_details',
        'logo_path',
        'legal_name',
        'ssm_number',
        'address_line1',
        'address_line2',
        'postcode',
        'city',
        'state',
        'whatsapp_number',
        'payment_note',
        'plan_id',
        'discount_config',
        'billing_config',
        'deposit_enabled',
        'deposit_amount',
        'deposit_note',
        'terms_enabled',
    ];

    /**
     * Never serialised: BusOperator is returned wholesale by /me (to every role,
     * parents included) and by the public registration lookup.
     */
    protected $hidden = [
        'billplz_secret_key',
        'billplz_x_signature_key',
        // Platform-team context; the operator/parents only need to know *that* they're suspended.
        'suspended_reason',
    ];

    protected $casts = [
        'bank_details' => 'array',
        'discount_config' => 'array',
        'billing_config' => 'array',
        'billplz_secret_key' => 'encrypted',
        'billplz_x_signature_key' => 'encrypted',
        'billplz_sandbox' => 'boolean',
        'deposit_enabled' => 'boolean',
        'deposit_amount' => 'decimal:2',
        'terms_enabled' => 'boolean',
        'suspended_at' => 'datetime',
    ];

    protected $appends = ['logo_url', 'billplz_enabled'];

    /** Malaysian states and federal territories, for the address form. */
    public const STATES = [
        'Johor', 'Kedah', 'Kelantan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis',
        'Pulau Pinang', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu',
        'Kuala Lumpur', 'Labuan', 'Putrajaya',
    ];

    /** The office address as one line ("12 Jalan Maju, 50000 Kuala Lumpur, Kuala Lumpur"), or null if none was given. */
    public function fullAddress(): ?string
    {
        $parts = array_filter([
            $this->address_line1,
            $this->address_line2,
            trim(($this->postcode ?? '').' '.($this->city ?? '')),
            $this->state,
        ], fn ($part) => filled($part));

        return $parts === [] ? null : implode(', ', $parts);
    }

    public function isSuspended(): bool
    {
        return $this->status === 'suspended';
    }

    protected function logoUrl(): Attribute
    {
        return Attribute::get(
            fn () => $this->logo_path ? Storage::disk('public')->url($this->logo_path) : null,
        );
    }

    /**
     * Parents can only pay online once the platform admin has entered all three
     * Billplz credentials for this operator (money goes straight to their account).
     */
    public function hasBillplz(): bool
    {
        return filled($this->billplz_secret_key)
            && filled($this->billplz_x_signature_key)
            && filled($this->billplz_collection_id);
    }

    /**
     * The schools this operator's routes go to: what a parent picks from when applying.
     * Read without the tenant scope because the registration page has no signed-in user.
     *
     * @return list<string>
     */
    public function schoolOptions(): array
    {
        return Route::withoutGlobalScopes()
            ->where('tenant_id', $this->id)
            ->whereNotNull('school_destination')
            ->where('school_destination', '!=', '')
            ->distinct()
            ->orderBy('school_destination')
            ->pluck('school_destination')
            ->map(fn ($school) => trim($school))
            ->unique()
            ->values()
            ->all();
    }

    /** The latest version of this operator's terms, or null when they are switched off or never written. */
    public function activeTerms(): ?OperatorTerm
    {
        if (! $this->terms_enabled) {
            return null;
        }

        return $this->latestTerms();
    }

    /** The latest version written, even if the terms are switched off (the editor shows it). */
    public function latestTerms(): ?OperatorTerm
    {
        return OperatorTerm::withoutGlobalScopes()
            ->where('tenant_id', $this->id)
            ->orderByDesc('version')
            ->first();
    }

    /** A deposit is only asked for when it is switched on, has an amount, and the parent can actually pay online. */
    public function requiresDeposit(): bool
    {
        return $this->deposit_enabled
            && (float) $this->deposit_amount > 0
            && $this->hasBillplz();
    }

    protected function billplzEnabled(): Attribute
    {
        return Attribute::get(fn () => $this->hasBillplz());
    }

    /**
     * What the admin UI may know about the credentials — presence only, never the keys.
     */
    public function billplzSummary(): array
    {
        return [
            'enabled' => $this->hasBillplz(),
            'sandbox' => (bool) $this->billplz_sandbox,
            'collection_id' => $this->billplz_collection_id,
            'has_secret_key' => filled($this->billplz_secret_key),
            'has_x_signature_key' => filled($this->billplz_x_signature_key),
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $operator) {
            if (empty($operator->operator_code)) {
                $operator->operator_code = $operator->generateUniqueOperatorCode();
            }

            // Every operator is on a plan; new ones start on the default.
            if (empty($operator->plan_id)) {
                $operator->plan_id = Plan::default()?->id;
            }
        });
    }

    /**
     * The 5-digit code parents enter on the landing page to find their operator
     * (spec §6.2 step 1's "registration link" made human-shareable — no URL to send).
     */
    private function generateUniqueOperatorCode(): string
    {
        do {
            $code = str_pad((string) random_int(0, 99999), 5, '0', STR_PAD_LEFT);
        } while (self::where('operator_code', $code)->exists());

        return $code;
    }

    public const DEFAULT_DISCOUNT_CONFIG = [
        'sibling_discounts' => [
            '1' => 0,
            '2' => 10,
            '3' => 15,
        ],
    ];

    /**
     * The operator's discount config merged over the spec's default rates,
     * so unset tenants (and partially-configured ones) still behave sensibly.
     */
    public function resolvedDiscountConfig(): array
    {
        $config = $this->discount_config ?? [];

        return [
            // array_replace (not array_merge) — sibling tier keys ('1','2','3') are
            // numeric strings, and array_merge silently reindexes numeric keys from 0.
            'sibling_discounts' => array_replace(
                self::DEFAULT_DISCOUNT_CONFIG['sibling_discounts'],
                $config['sibling_discounts'] ?? [],
            ),
        ];
    }

    public const DEFAULT_BILLING_CONFIG = [
        'due_day' => 7,
        'billed_months' => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        // 'auto': the daily job makes every bill. 'manual': the operator
        // reviews the Next bills list and creates them.
        'mode' => 'auto',
    ];

    /**
     * When bills are due and which months of the year are billed at all
     * (operators untick school-holiday months). Defaults to every month.
     */
    public function resolvedBillingConfig(): array
    {
        $config = $this->billing_config ?? [];

        $months = array_map('intval', $config['billed_months'] ?? self::DEFAULT_BILLING_CONFIG['billed_months']);
        sort($months);

        return [
            'due_day' => (int) ($config['due_day'] ?? self::DEFAULT_BILLING_CONFIG['due_day']),
            'billed_months' => array_values(array_unique($months)),
            'mode' => ($config['mode'] ?? null) === 'manual' ? 'manual' : 'auto',
        ];
    }

    /** True when this operator creates bills themselves instead of the daily job. */
    public function billsAreManual(): bool
    {
        return $this->resolvedBillingConfig()['mode'] === 'manual';
    }

    /**
     * When bills were last made and how, for the Next bills page. Kept in the
     * billing settings JSON; a quiet day with nothing to bill doesn't overwrite it.
     *
     * @return array{at: string, source: string, generated: int, skipped: int}|null
     */
    public function lastBillRun(): ?array
    {
        return ($this->billing_config ?? [])['last_run'] ?? null;
    }

    public function recordBillRun(string $source, int $generated, int $skipped): void
    {
        $this->update([
            'billing_config' => array_replace($this->billing_config ?? [], [
                'last_run' => [
                    'at' => now()->toIso8601String(),
                    'source' => $source,
                    'generated' => $generated,
                    'skipped' => $skipped,
                ],
            ]),
        ]);
    }

    /** The things the dashboard's "needs attention" list (and the matching list filter) is made of. */
    public const ATTENTION = ['new', 'no_billplz', 'no_students', 'over_limit', 'inactive'];

    public function scopeBillplzConnected(Builder $query): void
    {
        $query->whereNotNull('bus_operators.billplz_secret_key')
            ->whereNotNull('bus_operators.billplz_x_signature_key')
            ->whereNotNull('bus_operators.billplz_collection_id');
    }

    public function scopeBillplzMissing(Builder $query): void
    {
        $query->where(fn (Builder $q) => $q
            ->whereNull('bus_operators.billplz_secret_key')
            ->orWhereNull('bus_operators.billplz_x_signature_key')
            ->orWhereNull('bus_operators.billplz_collection_id'));
    }

    /** More active students than the plan's limit; plans with no limit never qualify. */
    public function scopeOverPlanLimit(Builder $query): void
    {
        $query->whereHas('plan', fn (Builder $plan) => $plan
            ->whereNotNull('student_limit')
            ->whereRaw(
                '(select count(*) from students where students.tenant_id = bus_operators.id and students.enrollment_status = ?) > plans.student_limit',
                ['active'],
            ));
    }

    /**
     * One "needs a look" reason. Suspended operators are excluded: they have
     * already been dealt with.
     */
    public function scopeAttention(Builder $query, string $kind): void
    {
        $query->where('bus_operators.status', 'active');

        match ($kind) {
            'new' => $query->where('bus_operators.created_at', '>=', now()->subDays(7)),
            'no_billplz' => $query->billplzMissing(),
            'no_students' => $query
                ->where('bus_operators.created_at', '<=', now()->subDays(7))
                ->whereDoesntHave('students'),
            'over_limit' => $query->overPlanLimit(),
            'inactive' => $query
                ->where('bus_operators.created_at', '<=', now()->subDays(30))
                ->whereDoesntHave('users', fn (Builder $users) => $users
                    ->operatorOwners()
                    ->where('last_login_at', '>=', now()->subDays(30))),
        };
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function notes(): HasMany
    {
        return $this->hasMany(OperatorNote::class, 'tenant_id');
    }

    /** The operator's owner login — who "log in as operator" and password resets act on. */
    public function adminUser(): ?User
    {
        return $this->users()->operatorOwners()->orderBy('id')->first();
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'tenant_id');
    }

    public function buses(): HasMany
    {
        return $this->hasMany(Bus::class, 'tenant_id');
    }

    public function routes(): HasMany
    {
        return $this->hasMany(Route::class, 'tenant_id');
    }

    public function staff(): HasMany
    {
        return $this->hasMany(Staff::class, 'tenant_id');
    }

    public function parents(): HasMany
    {
        return $this->hasMany(ParentProfile::class, 'tenant_id');
    }

    public function students(): HasMany
    {
        return $this->hasMany(Student::class, 'tenant_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class, 'tenant_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'tenant_id');
    }
}
