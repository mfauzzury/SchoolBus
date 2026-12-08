<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A parent's acceptance of one version of the operator's terms, taken at sign-up. */
class TermAcceptance extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'tenant_id', 'parent_id', 'operator_term_id', 'accepted_at', 'ip_address', 'user_agent', 'consents',
    ];

    protected $casts = [
        'accepted_at' => 'datetime',
        'consents' => 'array',
    ];

    public function parentProfile(): BelongsTo
    {
        return $this->belongsTo(ParentProfile::class, 'parent_id');
    }

    public function terms(): BelongsTo
    {
        return $this->belongsTo(OperatorTerm::class, 'operator_term_id')->withoutGlobalScopes();
    }

    /** The shape the apps show to the operator. */
    public function summary(): array
    {
        $terms = $this->terms;

        return [
            'accepted_at' => $this->accepted_at,
            'version' => $terms?->version,
            'title' => $terms?->title,
            'consents' => $this->consents,
        ];
    }
}
