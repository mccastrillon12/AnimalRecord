import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeController,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import type { Response } from 'express';
import { join } from 'node:path';
import { validate as isUuid } from 'uuid';
import { AnimalAccessPolicy } from '../../context/animal/application/animal-access-policy';
import {
  animalProfilePictureKey,
  type AnimalMediaDownloadStorage,
} from '../../context/animal-media/domain/animal-media-download-storage';
import {
  MongoAnimalSharing,
  type SharingSettings,
} from '../../context/animal-sharing/mongo-animal-sharing';
import { AnimalWriteCoordinator } from '../../context/animal-transfer/application/animal-write-coordinator';
import { CatalogsFinder } from '../../context/catalogs/application/catalogs-finder';
import { isCivilDate } from '../../context/shared/domain/civil-date';
import { ConflictError } from '../../context/shared/domain/errors/ConflictError';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import { animalSharePage, unavailableSharePage } from './animal-share-page';

const noStore = 'private, no-store';
const countryDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const weightFormat = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 2,
});
const speciesLabels = new Map([
  ['DOG', 'Canino'],
  ['CAT', 'Felino'],
  ['CATTLE', 'Bovino'],
  ['HORSE', 'Equino'],
  ['PIG', 'Porcino'],
]);
const sexLabels = new Map([
  ['MALE', 'Macho'],
  ['FEMALE', 'Hembra'],
]);
const reproductiveLabels = new Map([
  ['INTACT', 'Intacto'],
  ['NEUTERED', 'Esterilizado'],
]);
const maxPhotoBytes = 5 * 1024 * 1024;
const shareAssets = new Set([
  'background-gradient.svg',
  'R.svg',
  'Imagotipo_blanco.png',
  'dog_icon.svg',
  'cat_icon.svg',
  'bovino_icon.svg',
  'equino_icon.svg',
  'NotoSans-Regular.ttf',
  'NotoSans-SemiBold.ttf',
  'TitilliumWeb-Bold.ttf',
  'photo-fallback.js',
]);

class SharingDto implements SharingSettings {
  @ApiProperty() @IsBoolean() showPhone: boolean;
  @ApiProperty() @IsBoolean() showEmail: boolean;
}

@ApiTags('animal-sharing')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('animals/:animalId/share')
export class AnimalSharingController {
  constructor(
    private readonly sharing: MongoAnimalSharing,
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
  ) {}

  @Get()
  @Header('Cache-Control', noStore)
  async settings(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Request() req: AuthenticatedRequest,
  ) {
    await this.access.findOwnedAnimal(animalId, req.user.id);
    const settings = await this.sharing.settings(animalId, req.user.id);
    await this.access.findOwnedAnimal(animalId, req.user.id);
    return settings;
  }

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', noStore)
  enable(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.writes.run(
      [animalId],
      req.user.id,
      async () => {
        const animal = await this.access.findOwnedAnimal(animalId, req.user.id);
        if (animal.isActive === false)
          throw new ConflictError('The animal is inactive');
        return this.sharing.enable(animalId, req.user.id);
      },
      { kind: 'ANIMAL_SHARE_UPDATE' },
    );
  }

  @Put()
  @Header('Cache-Control', noStore)
  update(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Request() req: AuthenticatedRequest,
    @Body() input: SharingDto,
  ) {
    return this.writes.run(
      [animalId],
      req.user.id,
      () => this.sharing.update(animalId, req.user.id, input),
      { kind: 'ANIMAL_SHARE_UPDATE' },
    );
  }

  @Delete()
  @HttpCode(204)
  async revoke(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Request() req: AuthenticatedRequest,
  ) {
    await this.writes.run(
      [animalId],
      req.user.id,
      () => this.sharing.revoke(animalId, req.user.id),
      { kind: 'ANIMAL_SHARE_UPDATE' },
    );
  }
}

type SharedAnimal = NonNullable<
  Awaited<ReturnType<MongoAnimalSharing['load']>>
>['animal'];

function monthAge(total: number) {
  const years = Math.floor(total / 12);
  const months = total % 12;
  const yearText = `${years} ${years === 1 ? 'año' : 'años'}`;
  const monthText = `${months} ${months === 1 ? 'mes' : 'meses'}`;
  if (!years) return monthText;
  return months ? `${yearText} y ${monthText}` : yearText;
}

function age(animal: SharedAnimal, now = new Date()) {
  const date = animal.birthDate;
  const today = countryDate.format(now);
  if (!animal.unknownBirthDate && isCivilDate(date) && today >= date) {
    const days = (Date.parse(today) - Date.parse(date)) / 86_400_000;
    if (days < 30) return `${days} ${days === 1 ? 'día' : 'días'}`;
    const [year, month, day] = date.split('-').map(Number);
    const [thisYear, thisMonth, thisDay] = today.split('-').map(Number);
    const months = Math.max(
      1,
      (thisYear - year) * 12 + thisMonth - month - Number(thisDay < day),
    );
    return monthAge(months);
  }
  const { approximateAgeMinMonths: min, approximateAgeMaxMonths: max } = animal;
  if (
    min !== undefined &&
    max !== undefined &&
    Number.isSafeInteger(min) &&
    Number.isSafeInteger(max) &&
    min >= 0 &&
    max >= min
  ) {
    if (min === max) return `Aprox. ${monthAge(min)}`;
    if (max < 12) return `Aprox. ${min}–${max} meses`;
    if (min % 12 === 0 && max % 12 === 0)
      return `Aprox. ${min / 12}–${max / 12} años`;
    return `Aprox. ${monthAge(min)} – ${monthAge(max)}`;
  }
}

function catalogLabel(
  value: string | undefined,
  entries: readonly { id: string; name: string }[],
) {
  return (
    value &&
    (entries.find(({ id }) => id === value)?.name ??
      (isUuid(value) ? undefined : value))
  );
}

function publicHeaders(response: Response) {
  response.set({
    'Cache-Control': noStore,
    'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'none'; img-src 'self'; font-src 'self'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  });
}

@ApiExcludeController()
@Controller('a')
export class PublicAnimalSharingController {
  private readonly logger = new Logger(PublicAnimalSharingController.name);

  constructor(
    private readonly sharing: MongoAnimalSharing,
    private readonly catalogs: CatalogsFinder,
    @Inject('IStorageService')
    private readonly images: AnimalMediaDownloadStorage,
  ) {}

  @Get('assets/:filename')
  asset(@Param('filename') filename: string, @Res() response: Response) {
    if (!shareAssets.has(filename)) {
      response.sendStatus(404);
      return;
    }
    response.set('X-Content-Type-Options', 'nosniff');
    response.sendFile(filename, {
      root: join(__dirname, 'assets'),
      maxAge: '1h',
    });
  }

  @Get(':token')
  async page(@Param('token') token: string, @Res() response: Response) {
    publicHeaders(response);
    try {
      const shared = await this.sharing.load(token);
      if (!shared) {
        response.status(404).type('html').send(unavailableSharePage());
        return;
      }
      const { animal, owner, ownerId, animalId } = shared;
      const species = await this.catalogs.findAllSpecies();
      const family = species.find(
        ({ id, name }) =>
          id === animal.species ||
          name === animal.species ||
          name === speciesLabels.get(animal.species),
      );
      const [breeds, temperaments, purposes] = family
        ? await Promise.all([
            this.catalogs.findBreedsBySpecies(family.id),
            this.catalogs.findAllTemperaments(family.id),
            this.catalogs.findAllAnimalPurposes(family.id),
          ])
        : [[], [], []];
      const photoKey = animalProfilePictureKey(
        this.images,
        ownerId,
        animalId,
        animal.profilePictureUrl,
      );
      response.type('html').send(
        animalSharePage({
          animalName: animal.name,
          ownerName: owner.name,
          family:
            family?.name ?? speciesLabels.get(animal.species) ?? animal.species,
          photoPath: photoKey ? `/a/${token}/photo` : undefined,
          fields: [
            ['Animal Record ID', animal.code],
            ['Familia', family?.name ?? catalogLabel(animal.species, [])],
            ['Raza', catalogLabel(animal.breed, breeds)],
            ['Sexo', sexLabels.get(animal.sex) ?? catalogLabel(animal.sex, [])],
            [
              'Estado reproductivo',
              reproductiveLabels.get(animal.reproductiveStatus) ??
                catalogLabel(animal.reproductiveStatus, []),
            ],
            ['Edad', age(animal)],
            [
              'Peso',
              typeof animal.weight === 'number' &&
              Number.isFinite(animal.weight) &&
              animal.weight > 0
                ? `${weightFormat.format(animal.weight)} kg`
                : undefined,
            ],
            [
              'Temperamento',
              animal.temperament
                ?.map((value) => catalogLabel(value, temperaments))
                .filter(Boolean)
                .join(', '),
            ],
            ['Alergia a', animal.allergies],
            ['Propósito', catalogLabel(animal.purpose, purposes)],
            ['Tipo de alimentación', catalogLabel(animal.feedingType, [])],
          ],
          contacts: [
            ['Número celular', owner.cellPhone],
            ['Correo electrónico', owner.email],
          ],
        }),
      );
    } catch {
      this.logger.warn('public-animal-share-render-unavailable');
      response.status(503).type('html').send(unavailableSharePage(true));
    }
  }

  @Get(':token/photo')
  async photo(@Param('token') token: string, @Res() response: Response) {
    publicHeaders(response);
    try {
      const shared = await this.sharing.load(token);
      const key =
        shared &&
        animalProfilePictureKey(
          this.images,
          shared.ownerId,
          shared.animalId,
          shared.animal.profilePictureUrl,
        );
      if (!key) {
        response.sendStatus(404);
        return;
      }
      const { downloadUrl } = await this.images.signAnimalMediaDownload(key);
      const file = await fetch(downloadUrl, {
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      const type = file.headers.get('content-type') ?? '';
      if (
        !file.ok ||
        !file.body ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(type) ||
        Number(file.headers.get('content-length')) > maxPhotoBytes
      ) {
        await file.body?.cancel();
        response.sendStatus(404);
        return;
      }
      const reader = file.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxPhotoBytes) {
          await reader.cancel();
          response.sendStatus(404);
          return;
        }
        chunks.push(value);
      }
      response.type(type).send(Buffer.concat(chunks, size));
    } catch {
      this.logger.warn('public-animal-share-photo-unavailable');
      response.sendStatus(503);
    }
  }
}
