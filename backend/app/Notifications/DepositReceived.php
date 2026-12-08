<?php

namespace App\Notifications;

use App\Models\StudentApplication;
use App\Services\ReceiptBuilder;
use App\Support\EmailTemplates;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Notifications\Messages\MailMessage;

/** The parent's receipts for sign-up deposits (one PDF per child), attached to one email. */
class DepositReceived extends PlatformNotification
{
    /**
     * @param  list<string>  $students  the children's names
     * @param  list<int>  $applicationIds  Only ids are kept: the notification is queued, and the
     *                                     PDFs are drawn in toMail() by the worker, not stored in the job.
     */
    public function __construct(
        private readonly string $operator,
        private readonly string $parent,
        private readonly array $students,
        private readonly string $amount,
        private readonly string $paidOn,
        private readonly array $applicationIds = [],
    ) {}

    /** The email as drawn in the Owner's template preview: sample data, no attachment. */
    public static function sample(string $operator, string $parent, string $student): self
    {
        return new self($operator, $parent, [$student], '50.00', now()->toDateString());
    }

    public function subjectLine(): string
    {
        return EmailTemplates::text('deposit_received', 'subject', $this->values());
    }

    private function values(): array
    {
        return [
            'operator' => $this->operator,
            'parent' => $this->parent,
            'student' => self::plain(implode(', ', $this->students)),
            'amount' => self::money($this->amount),
            'date' => self::date($this->paidOn),
        ];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject($this->subjectLine())
            ->greeting('Salam '.self::plain($this->parent).',')
            ->line(EmailTemplates::line('deposit_received', 'intro', $this->values()))
            ->action(EmailTemplates::text('deposit_received', 'button'), self::url('/parent/dashboard'))
            ->line(EmailTemplates::line('deposit_received', 'outro', $this->values()))
            ->salutation(self::brand());

        $applications = $this->applicationIds === []
            ? collect()
            : StudentApplication::withoutGlobalScopes()->whereIn('id', $this->applicationIds)->orderBy('id')->get();

        foreach ($applications as $application) {
            if (! $application->deposit_paid_at) {
                continue;
            }

            $pdf = Pdf::loadView('receipts.deposit', app(ReceiptBuilder::class)->depositViewData($application))->output();
            $mail->attachData($pdf, "deposit-receipt-{$application->deposit_receipt_number}.pdf", ['mime' => 'application/pdf']);
        }

        return $mail;
    }
}
