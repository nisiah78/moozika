<?php

declare(strict_types=1);

namespace App\Service;

/**
 * Levée par le handler pour un incident d'infrastructure, afin que Messenger retente.
 *
 * Porte la classification d'origine : si les retries s'épuisent, le listener d'échec
 * (`TranscriptionFailureListener`) doit pouvoir marquer le job avec le VRAI code/message
 * (ex. `timeout`) au lieu de reclasser le texte de l'exception, qui a perdu le détail brut.
 */
final class RetryableTranscriptionException extends \RuntimeException
{
    public function __construct(public readonly TranscriptionError $error)
    {
        parent::__construct(sprintf('%s (%s)', $error->userMessage, $error->code));
    }
}
