<?php

declare(strict_types=1);

namespace App\EventListener;

use App\Entity\TranscriptionJob;
use App\Message\TranscribeMessage;
use App\Service\RetryableTranscriptionException;
use App\Service\TranscriptionError;
use App\Service\TranscriptionPublisher;
use App\Service\TranscriptionService;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\Persistence\ManagerRegistry;
use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Messenger\Event\WorkerMessageFailedEvent;
use Symfony\Component\Messenger\Exception\HandlerFailedException;
use Symfony\Component\Uid\Uuid;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;

/**
 * Dernier filet : une transcription dont le handler a LEVÉ (au lieu de conclure lui-même)
 * et dont Messenger a épuisé les retries est marquée `failed` et publiée sur Mercure.
 *
 * Sans lui, le job reste `running` au pourcentage où il s'est arrêté : le handler le passe
 * en `running` et le publie AVANT d'appeler omr-service, donc une erreur de transport
 * (DNS, connexion refusée) laisse l'utilisateur sur « Démarrage de la transcription… · 0 % »
 * jusqu'au nettoyage à 3 h (`CleanupTranscriptionsCommand`). Cas réellement observé :
 * `Could not resolve host: omr-service`, message parti en transport `failed`, job orphelin.
 */
#[AsEventListener(event: WorkerMessageFailedEvent::class)]
final class TranscriptionFailureListener
{
    public function __construct(
        private readonly ManagerRegistry $registry,
        private readonly TranscriptionService $transcriptions,
        private readonly TranscriptionPublisher $publisher,
        private readonly LoggerInterface $logger,
    ) {
    }

    public function __invoke(WorkerMessageFailedEvent $event): void
    {
        $message = $event->getEnvelope()->getMessage();
        if (!$message instanceof TranscribeMessage || $event->willRetry()) {
            return;
        }

        $em = $this->entityManager();
        $job = $this->loadActiveJob($em, $message->jobId);
        if (null === $job) {
            // Déjà réglé (ex. `readSource` a marqué `source_missing`), annulé, ou supprimé.
            return;
        }

        $error = $this->classify($event->getThrowable());

        $job->setStatus(TranscriptionJob::STATUS_FAILED)
            ->setError($error->code, $error->userMessage, $error->rawDetail)
            ->setMessage('Échec de la transcription.')
            ->bumpUpdatedAt();
        $em->flush();
        $this->publisher->publish($job);
        $this->transcriptions->discardSource($job);

        $this->logger->warning('Transcription {id} abandonnée après retries ({code}) : {detail}', [
            'id' => $message->jobId,
            'code' => $error->code,
            'detail' => $error->rawDetail,
        ]);
    }

    private function entityManager(): EntityManagerInterface
    {
        $em = $this->registry->getManagerForClass(TranscriptionJob::class);
        // Une exception Doctrine dans le handler ferme l'EM : il faut le rouvrir pour écrire.
        if (!$em instanceof EntityManagerInterface || !$em->isOpen()) {
            $em = $this->registry->resetManager();
        }
        if (!$em instanceof EntityManagerInterface) {
            throw new \LogicException('Aucun EntityManager Doctrine ORM pour TranscriptionJob.');
        }

        return $em;
    }

    private function loadActiveJob(EntityManagerInterface $em, string $jobId): ?TranscriptionJob
    {
        try {
            $uuid = Uuid::fromString($jobId);
        } catch (\Throwable) {
            return null;
        }

        $job = $em->find(TranscriptionJob::class, $uuid);
        if (null === $job) {
            return null;
        }

        // L'instance peut venir de l'identity map du handler : relire le statut réel, une
        // annulation a pu être posée entre-temps par la requête HTTP.
        $em->refresh($job);

        return $job->isActive() ? $job : null;
    }

    private function classify(\Throwable $throwable): TranscriptionError
    {
        $errors = $throwable instanceof HandlerFailedException
            ? $throwable->getWrappedExceptions()
            : [$throwable];

        foreach ($errors as $e) {
            if ($e instanceof RetryableTranscriptionException) {
                return $e->error;
            }
        }

        foreach ($errors as $e) {
            for ($cur = $e; null !== $cur; $cur = $cur->getPrevious()) {
                if ($cur instanceof TransportExceptionInterface) {
                    return TranscriptionError::unreachable($cur->getMessage());
                }
            }
        }

        $first = reset($errors);

        return TranscriptionError::fromDetail(false !== $first ? $first->getMessage() : $throwable->getMessage());
    }
}
