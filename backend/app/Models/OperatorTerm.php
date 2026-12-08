<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

/** One published version of an operator's terms & consent. Never edited once published. */
class OperatorTerm extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'version', 'title', 'sections', 'consents', 'published_at'];

    protected $casts = [
        'sections' => 'array',
        'consents' => 'array',
        'published_at' => 'datetime',
    ];
}
