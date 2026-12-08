<?php

namespace App\Models;

use App\Enums\BillingPeriod;
use App\Enums\PackageType;
use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentApplication extends Model
{
    use BelongsToTenant, HasFactory;

    protected $fillable = [
        'tenant_id',
        'parent_id',
        'full_name',
        'date_of_birth',
        'ic_number',
        'gender',
        'school_name',
        'package_type',
        'billing_period',
        'status',
        'route_id',
        'fee_override',
        'rejection_reason',
        'reviewed_by',
        'reviewed_at',
        'resulting_student_id',
        'parent_note',
        'deposit_status',
        'deposit_amount',
        'deposit_note',
        'deposit_paid_at',
        'deposit_reference',
    ];

    protected $appends = ['deposit_receipt_number'];

    protected $casts = [
        'deposit_amount' => 'decimal:2',
        'deposit_paid_at' => 'datetime',
        'date_of_birth' => 'date',
        'package_type' => PackageType::class,
        'billing_period' => BillingPeriod::class,
        'fee_override' => 'decimal:2',
        'reviewed_at' => 'datetime',
    ];

    /** Deposit receipts are numbered from the application, e.g. D-000042. Null until the deposit is paid. */
    public function getDepositReceiptNumberAttribute(): ?string
    {
        return $this->deposit_paid_at ? 'D-'.str_pad((string) $this->id, 6, '0', STR_PAD_LEFT) : null;
    }

    /** True while a required deposit has not been paid yet. */
    public function depositIsUnpaid(): bool
    {
        return $this->deposit_status === 'unpaid';
    }

    public function parentProfile(): BelongsTo
    {
        return $this->belongsTo(ParentProfile::class, 'parent_id');
    }

    public function route(): BelongsTo
    {
        return $this->belongsTo(Route::class);
    }

    public function resultingStudent(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'resulting_student_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
