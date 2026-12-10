<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Trip extends Model
{
    use BelongsToTenant, HasFactory;

    /** A school run is over well within this. A trip still running after it was forgotten. */
    public const MAX_HOURS = 3;

    protected $fillable = [
        'tenant_id',
        'route_id',
        'staff_id',
        'bus_id',
        'direction',
        'status',
        'started_at',
        'ended_at',
    ];

    protected $casts = [
        'started_at' => 'datetime',
        'ended_at' => 'datetime',
    ];

    /**
     * Trips of one day where the operators are (see config app.billing_timezone).
     * created_at is stored in UTC, whose day turns over at 8am in Malaysia —
     * in the middle of the morning run.
     */
    public function scopeOnLocalDay(Builder $query, ?CarbonInterface $moment = null): Builder
    {
        $day = ($moment ?? now())->copy()->setTimezone(config('app.billing_timezone'));

        return $query->whereBetween('created_at', [
            $day->copy()->startOfDay()->setTimezone(config('app.timezone')),
            $day->copy()->endOfDay()->setTimezone(config('app.timezone')),
        ]);
    }

    /** Running for longer than any school run takes. */
    public function scopeForgotten(Builder $query): Builder
    {
        return $query->where('status', 'active')->where('started_at', '<', now()->subHours(self::MAX_HOURS));
    }

    public function isForgotten(): bool
    {
        return $this->status === 'active' && $this->started_at?->lt(now()->subHours(self::MAX_HOURS)) === true;
    }

    /**
     * Ends a trip the driver did not, so nobody can go on following where they
     * drive. It counts as ended when its time ran out, not when we noticed.
     */
    public function endAsForgotten(): void
    {
        $this->update(['status' => 'completed', 'ended_at' => $this->started_at->copy()->addHours(self::MAX_HOURS)]);
    }

    /** The day this trip is on, where the operators are. */
    public function localDay(): CarbonInterface
    {
        return ($this->created_at ?? now())->copy()->setTimezone(config('app.billing_timezone'));
    }

    public function route(): BelongsTo
    {
        return $this->belongsTo(Route::class);
    }

    public function staff(): BelongsTo
    {
        return $this->belongsTo(Staff::class);
    }

    public function bus(): BelongsTo
    {
        return $this->belongsTo(Bus::class);
    }

    public function location(): HasOne
    {
        return $this->hasOne(TripLocation::class);
    }
}
