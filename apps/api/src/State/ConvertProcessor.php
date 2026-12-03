<?php

declare(strict_types=1);

namespace App\State;

use ApiPlatform\Metadata\Operation;
use ApiPlatform\State\ProcessorInterface;
use App\ApiResource\ConvertResource;
use App\Service\OmrClient;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Custom write layer for conversion endpoints.
 *
 * @implements ProcessorInterface<mixed, ConvertResource>
 */
final class ConvertProcessor implements ProcessorInterface
{
    public function __construct(
        private readonly OmrClient $omr,
    ) {
    }

    public function process(mixed $data, Operation $operation, array $uriVariables = [], array $context = []): mixed
    {
        $name = $operation->getName();

        return match ($name) {
            'convert_model_to_musicxml' => $this->processModelToMusicxml($data),
            'convert_solfa_parse' => $this->processSolfaParse($data),
            default => throw new \RuntimeException(sprintf('Unknown Convert operation: %s', (string) $name)),
        };
    }

    private function processModelToMusicxml(mixed $data): ConvertResource
    {
        if (!$data instanceof ConvertResource) {
            throw new UnprocessableEntityHttpException('JSON invalide');
        }

        if (!is_array($data->models) || [] === $data->models) {
            throw new UnprocessableEntityHttpException('models[] est requis');
        }

        $models = self::objectList($data->models, 'models');

        try {
            $result = $this->omr->musicxmlFromModels(
                $models,
                (string) ($data->title ?? ''),
                (string) ($data->composer ?? ''),
                (string) ($data->work ?? ''),
            );
        } catch (\Throwable $e) {
            throw self::omrHttpException($e);
        }

        $out = new ConvertResource();
        // Forme garantie par OmrClient (vérifiée à l'exécution, pas seulement en PHPDoc).
        $out->musicxml = $result['musicxml'];
        $out->voices = $result['voices'];

        return $out;
    }

    private function processSolfaParse(mixed $data): ConvertResource
    {
        if (!$data instanceof ConvertResource) {
            throw new UnprocessableEntityHttpException('JSON invalide');
        }

        $notation = trim((string) ($data->notation ?? ''));
        if ('' === $notation) {
            throw new UnprocessableEntityHttpException('notation est requis');
        }

        $triplets = null;
        if (null !== $data->triplets) {
            if (!is_array($data->triplets)) {
                throw new UnprocessableEntityHttpException('triplets doit être un tableau');
            }
            $triplets = self::objectList($data->triplets, 'triplets');
        }

        $dohOctave = $data->dohOctaveSnake ?? $data->dohOctave ?? 4;
        $beatType = $data->beatTypeSnake ?? $data->beatType ?? 4;

        try {
            $result = $this->omr->solfaParse(
                $notation,
                (string) ($data->tonic ?? 'C'),
                (string) ($data->clef ?? 'treble'),
                (int) $dohOctave,
                null !== $data->beats ? (int) $data->beats : null,
                (int) $beatType,
                $triplets,
            );
        } catch (\Throwable $e) {
            throw self::omrHttpException($e);
        }

        $out = new ConvertResource();
        // Forme garantie par OmrClient (vérifiée à l'exécution, pas seulement en PHPDoc).
        $out->model = $result['model'];
        $out->musicxml = $result['musicxml'];

        return $out;
    }

    /**
     * Valide qu'une entrée JSON client est une LISTE d'objets (`[{...}, {...}]`),
     * forme attendue par omr-service pour `models` et `triplets`. Un tableau
     * associatif, un élément scalaire ou une clé numérique dans un objet est une
     * requête invalide (422), plutôt qu'un payload transmis tel quel à Python.
     *
     * @param array<mixed> $raw
     *
     * @return list<array<string, mixed>>
     */
    private static function objectList(array $raw, string $field): array
    {
        if (!array_is_list($raw)) {
            throw new UnprocessableEntityHttpException(sprintf('%s doit être une liste', $field));
        }

        $out = [];
        foreach ($raw as $i => $item) {
            if (!is_array($item)) {
                throw new UnprocessableEntityHttpException(sprintf('%s[%d] doit être un objet', $field, $i));
            }
            $object = [];
            foreach ($item as $key => $value) {
                if (!is_string($key)) {
                    throw new UnprocessableEntityHttpException(sprintf('%s[%d] doit être un objet (clés nommées)', $field, $i));
                }
                $object[$key] = $value;
            }
            $out[] = $object;
        }

        return $out;
    }

    /**
     * `OmrClient` porte le code HTTP d'omr-service dans le code de l'exception
     * (ex. `new \RuntimeException($detail, 422)`). Un 4xx est une erreur MÉTIER
     * (le modèle envoyé est invalide, ex. altération non représentable en sol-fa) :
     * on la restitue telle quelle plutôt que de la maquiller en panne de service.
     * Seul ce qui n'a PAS de code 4xx exploitable (service injoignable, timeout,
     * 5xx d'omr-service) devient un vrai 502 Bad Gateway.
     */
    private static function omrHttpException(\Throwable $e): HttpException
    {
        $code = (int) $e->getCode();
        if ($code >= 400 && $code < 500) {
            return new HttpException($code, $e->getMessage(), $e);
        }

        return new HttpException(Response::HTTP_BAD_GATEWAY, $e->getMessage(), $e);
    }
}
