<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Deposit receipt {{ $receiptNumber }}</title>
    <style>
        body {
            font-family: Helvetica, Arial, sans-serif;
            font-size: 12px;
            color: #14161c;
            margin: 0;
            padding: 0;
        }
        .accent-bar { background-color: #ffce1b; height: 8px; width: 100%; font-size: 1px; line-height: 1px; }
        .page { padding: 28px 40px 40px; }

        table { border-collapse: collapse; }
        .full { width: 100%; }

        .header-table td { vertical-align: top; padding: 0; }
        .company-name { font-size: 19px; font-weight: bold; color: #14161c; }
        .company-tagline { font-size: 10px; color: #8a94a3; margin-top: 2px; }
        .receipt-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1.5px; color: #8a94a3; text-align: right; }
        .receipt-number { font-size: 13px; font-weight: bold; color: #14161c; text-align: right; margin-top: 2px; }

        .spacer { height: 18px; font-size: 1px; line-height: 1px;}

        .amount-table { width: 100%; background-color: #fdf3de; border: 1px solid #f2ddac; border-radius: 8px; }
        .amount-table td { padding: 14px 18px; }
        .amount-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1.5px; color: #8a6d23; }
        .amount-value { font-size: 26px; font-weight: bold; color: #14161c; margin-top: 2px; }
        .amount-status { text-align: right; font-size: 11px; font-weight: bold; color: #1a7a3c; white-space: nowrap; }
        .amount-status .dot {
            display: inline-block;
            width: 6px;
            height: 6px;
            background-color: #22c55e;
            border-radius: 3px;
        }

        .section-title {
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 1.5px;
            color: #8a94a3;
            padding-bottom: 6px;
        }

        .details-table { width: 100%; }
        .details-table > tbody > tr > td { vertical-align: top; width: 50%; padding: 0; }
        .meta-table { width: 100%; }
        .meta-table td { padding: 2.5px 0; font-size: 11.5px; }
        .meta-table td.label { color: #8a94a3; width: 105px; }
        .meta-table td.value { color: #14161c; }

        .line-table { width: 100%; margin-top: 6px; }
        .line-table thead th {
            text-align: left;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 1px;
            color: #8a94a3;
            border-bottom: 1px solid #e2e4e8;
            padding: 6px 0;
        }
        .line-table th.amount, .line-table td.amount { text-align: right; }
        .line-table td { padding: 9px 0; border-bottom: 1px solid #eef0f2; font-size: 12px; }
        .line-table tr.total-row td {
            border-bottom: none;
            border-top: 2px solid #14161c;
            font-weight: bold;
            font-size: 14px;
            padding-top: 12px;
        }

        .footer {
            margin-top: 26px;
            padding-top: 14px;
            border-top: 1px solid #e2e4e8;
            font-size: 10px;
            color: #8a94a3;
            text-align: center;
        }
        .footer .thanks { font-size: 11px; color: #14161c; font-weight: bold; margin-bottom: 3px; }
    </style>
</head>
<body>
    <div class="accent-bar">&nbsp;</div>
    <div class="page">
        <table class="full header-table">
            <tr>
                <td style="width: 60%;">
                    <div class="company-name">{{ $tenant->company_name }}</div>
                    @if ($tenant->legal_name && $tenant->legal_name !== $tenant->company_name)
                        <div class="company-tagline">{{ $tenant->legal_name }}</div>
                    @endif
                    @if ($tenant->ssm_number)
                        <div class="company-tagline">SSM: {{ $tenant->ssm_number }}</div>
                    @endif
                    @if ($address = $tenant->fullAddress())
                        <div class="company-tagline">{{ $address }}</div>
                    @endif
                    <div class="company-tagline">Operator Code: {{ $tenant->operator_code }}</div>
                    <div class="company-tagline">{{ $tenant->contact_phone }} &middot; {{ $tenant->email }}</div>
                </td>
                <td style="width: 40%;">
                    <div class="receipt-label">Deposit receipt</div>
                    <div class="receipt-number">{{ $receiptNumber }}</div>
                </td>
            </tr>
        </table>

        <div class="spacer">&nbsp;</div>

        <table class="amount-table">
            <tr>
                <td style="width: 55%;">
                    <div class="amount-label">Deposit received</div>
                    <div class="amount-value">RM {{ number_format((float) $application->deposit_amount, 2) }}</div>
                </td>
                <td style="width: 45%;" class="amount-status">
                    <span class="dot">&nbsp;</span>&nbsp; Received on {{ $paidOn }}
                </td>
            </tr>
        </table>

        <div class="spacer">&nbsp;</div>

        <table class="details-table">
            <tr>
                <td>
                    <div class="section-title">Booked for</div>
                    <table class="meta-table">
                        <tr>
                            <td class="label">Parent</td>
                            <td class="value">{{ $parentProfile->full_name }}</td>
                        </tr>
                        <tr>
                            <td class="label">Student</td>
                            <td class="value">{{ $application->full_name }}</td>
                        </tr>
                        <tr>
                            <td class="label">School</td>
                            <td class="value">{{ $application->school_name }}</td>
                        </tr>
                    </table>
                </td>
                <td>
                    <div class="section-title">Payment</div>
                    <table class="meta-table">
                        <tr>
                            <td class="label">Method</td>
                            <td class="value">Online payment (Billplz)</td>
                        </tr>
                        <tr>
                            <td class="label">Reference no.</td>
                            <td class="value">{{ $application->deposit_reference ?? '—' }}</td>
                        </tr>
                        <tr>
                            <td class="label">Application no.</td>
                            <td class="value">#{{ $application->id }}</td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>

        @if (filled($application->deposit_note))
            <div class="spacer">&nbsp;</div>
            <div class="section-title">Note from {{ $tenant->company_name }}</div>
            <div style="font-size: 11.5px; color: #14161c;">{!! nl2br(e($application->deposit_note)) !!}</div>
        @endif

        <div class="footer">
            <div class="thanks">Thank you for your deposit.</div>
            This receipt confirms a booking deposit received by {{ $tenant->company_name }} via BasSekolah.my.
            It is not a bill payment; monthly bills are issued separately once the application is approved.
        </div>
    </div>
</body>
</html>
