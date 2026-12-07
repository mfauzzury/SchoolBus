<?php

namespace App\Notifications;

use App\Models\StudentApplication;
use App\Services\ReceiptBuilder;
use App\Support\EmailTemplates;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Notifications\Messages\MailMessage;

/** The parent's receipt for a sign-up deposit, with the PDF attached. */
class DepositReceived extends PlatformNotification
{
    /**
     * @param  int|null  $applicationId  Only the id is kept: the notification is queued, and the
     *                                    PDF is drawn in toMail() by the worker, not stored in the job.
     */
    public function __construct(
        private readonly string $operator,
        private readonly string $parent,
        private readonly string $student,
        private readonly string $amount,
        private readonly string $paidOn,
        private readonly ?int $applicationId = null,
    ) {}

    /** The email as drawn in the Owner's template preview: sample data, no attachment. */
    public static function sample(string $operator, string $parent, string $student): self
    {
        return new self($operator, $parent, $student, '50.00', now()->toDateString());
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
            'student' => $this->student,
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

        $application = $this->applicationId
            ? StudentApplication::withoutGlobalScopes()->find($this->applicationId)
            : null;

        if ($application?->deposit_paid_at) {
            $pdf = Pdf::loadView('receipts.deposit', app(ReceiptBuilder::class)->depositViewData($application))->output();
            $mail->attachData($pdf, "deposit-receipt-{$application->deposit_receipt_number}.pdf", ['mime' => 'application/pdf']);
        }

        return $mail;
    }
}
