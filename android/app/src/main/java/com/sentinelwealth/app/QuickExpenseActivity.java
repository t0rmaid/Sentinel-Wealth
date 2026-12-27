package com.sentinelwealth.app;

import android.app.Activity;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Activity nativa leggera per l'inserimento rapido di una spesa dal widget.
 * Non apre la WebView né il database SQLite: salva nella coda locale persistente
 * senza esporre alcun saldo, categoria o dato del caveau.
 */
public class QuickExpenseActivity extends Activity {

    private long amountCents = 0L;
    private boolean updatingAmount = false;
    private EditText amountInput;
    private EditText payeeInput;
    private EditText noteInput;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        setContentView(R.layout.activity_quick_expense);

        if (getWindow() != null) {
            getWindow().setLayout(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.WRAP_CONTENT);
            getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);
        }

        amountInput = findViewById(R.id.quick_amount_input);
        payeeInput = findViewById(R.id.quick_payee_input);
        noteInput = findViewById(R.id.quick_note_input);
        final TextView subtitle = findViewById(R.id.quick_subtitle);
        final Button cancelBtn = findViewById(R.id.quick_btn_cancel);
        final Button saveBtn = findViewById(R.id.quick_btn_save);

        final int pendingCount = PendingExpenseStore.count(this);
        if (pendingCount > 0) {
            subtitle.setText(pendingCount == 1
                    ? "1 spesa già in coda · Verrà importata allo sblocco"
                    : pendingCount + " spese già in coda · Verranno importate allo sblocco");
        } else {
            subtitle.setText("Salva in coda · Verrà importata all'apertura dell'app");
        }

        // Inserimento stile POS/banca (6B): le cifre scorrono dai centesimi.
        amountInput.setText("0,00");
        amountInput.setSelection(amountInput.getText().length());
        amountInput.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (updatingAmount) return;
                updatingAmount = true;
                try {
                    final String digits = s.toString().replaceAll("\\D", "");
                    long parsed = 0L;
                    if (!digits.isEmpty()) {
                        final String trimmed = digits.length() > 11
                                ? digits.substring(digits.length() - 11)
                                : digits;
                        parsed = Long.parseLong(trimmed);
                    }
                    amountCents = parsed;
                    final String formatted = formatCentsPlain(parsed);
                    amountInput.setText(formatted);
                    amountInput.setSelection(formatted.length());
                } catch (Exception ignored) {
                    amountCents = 0L;
                    amountInput.setText("0,00");
                    amountInput.setSelection(4);
                } finally {
                    updatingAmount = false;
                }
            }
        });

        amountInput.requestFocus();

        cancelBtn.setOnClickListener(v -> finish());
        saveBtn.setOnClickListener(v -> handleSave());
    }

    private void handleSave() {
        if (amountCents <= 0L) {
            Toast.makeText(this, "Inserisci un importo maggiore di zero.", Toast.LENGTH_SHORT).show();
            amountInput.requestFocus();
            return;
        }
        final String payee = payeeInput.getText() != null ? payeeInput.getText().toString().trim() : "";
        final String note = noteInput.getText() != null ? noteInput.getText().toString().trim() : "";
        final Date now = new Date();
        final String localDate = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(now);
        final SimpleDateFormat isoFmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT);
        isoFmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        final String createdAt = isoFmt.format(now);

        final boolean ok = PendingExpenseStore.append(this, amountCents, payee, note, localDate, createdAt);
        if (ok) {
            final NumberFormat eur = NumberFormat.getCurrencyInstance(Locale.ITALY);
            Toast.makeText(
                    this,
                    "In coda: " + eur.format(amountCents / 100.0),
                    Toast.LENGTH_SHORT).show();
            finish();
        } else {
            Toast.makeText(this, "Errore nel salvataggio in coda.", Toast.LENGTH_SHORT).show();
        }
    }

    private static String formatCentsPlain(long cents) {
        final long euros = cents / 100L;
        final long rem = Math.abs(cents % 100L);
        return String.format(Locale.ITALY, "%d,%02d", euros, rem);
    }
}
