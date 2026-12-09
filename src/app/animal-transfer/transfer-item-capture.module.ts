import { DynamicModule, Module, Provider } from '@nestjs/common';
import {
  getConnectionToken,
  getModelToken,
  MongooseModule,
} from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { ManualGenealogyTransfer } from '../../context/animal-genealogy/application/manual-genealogy-transfer';
import { MongoGenealogyRequests } from '../../context/animal-genealogy/infrastructure/mongo-genealogy-requests';
import { MongoManualRelatives } from '../../context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { MongoFamilyBranches } from '../../context/animal-genealogy/infrastructure/mongo-family-branches';
import { MongoRegisteredGenealogy } from '../../context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import { ManualGenealogyStorageModule } from '../animal-genealogy/manual-genealogy-storage.module';
import { MongoCalendarEvents } from '../../context/calendar/infrastructure/mongo-calendar-events';
import { CalendarStorageModule } from '../calendar/calendar.module';
import { AnimalWeightStorageModule } from '../animal/animal-weight-storage.module';
import { DewormingStorageModule } from '../animal-deworming/deworming.module';
import { MongoDeworming } from '../../context/animal-deworming/mongo-deworming';
import { MongoAnimalWeights } from '../../context/animal-weight/infrastructure/mongo-animal-weights';
import { archiveDefinitionOnly } from '../../context/animal-transfer/domain/ownership-archive-reservation';
import {
  type InitialItemCopyProgress,
  InitialTransferItemProgress,
} from '../../context/animal-transfer/application/initial-transfer-item-progress';
import { TRANSFER_ACCEPTANCE_PROGRESS } from '../../context/animal-transfer/application/transfer-acceptance-execution';
import { InitialItemCopyExecution } from '../../context/animal-transfer/application/initial-item-copy-execution';
import {
  DirectTransferItemProgress,
  type DirectTransferStorage,
} from '../../context/animal-transfer/application/direct-transfer-item-progress';
import { ItemHistoricalCopyObserver } from '../../context/animal-transfer/application/item-historical-copy-observer';
import { ItemHistoricalPutDestinationPreparer } from '../../context/animal-transfer/application/item-historical-put-destination-preparer';
import { ItemHistoricalPutDispatcher } from '../../context/animal-transfer/application/item-historical-put-dispatcher';
import { ItemManifestObserver } from '../../context/animal-transfer/application/item-manifest-observer';
import { ItemManifestPreparer } from '../../context/animal-transfer/application/item-manifest-preparer';
import { ItemRecipientFinalPutDispatcher } from '../../context/animal-transfer/application/item-recipient-final-put-dispatcher';
import { ItemRecipientFinalCoverageObserver } from '../../context/animal-transfer/application/item-recipient-final-coverage-observer';
import { ItemRecipientProjectionReader } from '../../context/animal-transfer/application/item-recipient-projection-reader';
import { ItemSourceObservationPreparer } from '../../context/animal-transfer/application/item-source-observation-preparer';
import {
  ItemRecipientFinalPutArtifacts,
  ItemStagingPutArtifacts,
} from '../../context/animal-transfer/application/item-staging-put-artifacts';
import { ItemStagingPutDispatcher } from '../../context/animal-transfer/application/item-staging-put-dispatcher';
import type { ItemStableCutEvidenceProducer } from '../../context/animal-transfer/application/item-stable-cut-evidence-producer';
import { TransferItemCapture } from '../../context/animal-transfer/application/transfer-item-capture';
import { OwnershipArchiveCapture } from '../../context/animal-transfer/application/ownership-archive-capture';
import { isReservedArchiveGenerationKey } from '../../context/animal-media/domain/animal-media-upload';
import { ConflictError } from '../../context/shared/domain/errors/ConflictError';
import { PutVersionAuditSelectionReader } from '../../context/animal-transfer/application/put-version-audit-selection';
import type { OwnershipArchiveStorage } from '../../context/animal-transfer/domain/ownership-archive';
import type { ArchiveProjectionUrls } from '../../context/animal-transfer/domain/ownership-archive-recipient-projection';
import type { ItemCaptureStore } from '../../context/animal-transfer/domain/transfer-item-capture';
import type { ItemCopyRecordStore } from '../../context/animal-transfer/domain/transfer-item-copy-record';
import type {
  ItemFixedSourceReader,
  ItemHistoricalObjectReader,
  ItemSourceProfileReader,
  ItemSourceRetentionReader,
} from '../../context/animal-transfer/domain/transfer-item-historical-observation';
import type { ItemHistoricalPutDestinationAccreditationReader } from '../../context/animal-transfer/domain/transfer-item-historical-put-destination-protection';
import type { ItemHistoricalPutTransport } from '../../context/animal-transfer/domain/transfer-item-historical-put-transport';
import type { ItemSourceArtifactReader } from '../../context/animal-transfer/domain/transfer-item-source-artifact';
import type {
  ItemRecipientFinalPutArtifactSeal,
  ItemStagingPutArtifactSeal,
} from '../../context/animal-transfer/domain/transfer-item-staging-put-artifact';
import {
  itemStableCutAccreditationSelection,
  type ItemStableCutAccreditationSelection,
} from '../../context/animal-transfer/domain/transfer-item-stable-cut-evidence';
import { AwsItemHistoricalObjectReader } from '../../context/animal-transfer/infrastructure/storage/aws-item-historical-object-reader';
import { AwsPutVersionEvidencePublication } from '../../context/animal-transfer/infrastructure/storage/aws-put-version-evidence-publication';
import { AwsPutVersionEvidenceReconciliation } from '../../context/animal-transfer/infrastructure/storage/aws-put-version-evidence-reconciliation';
import {
  type InitialPutConfiguration,
  InitialItemPutPreparation,
} from '../../context/animal-transfer/infrastructure/storage/initial-item-put-preparation';
import {
  MongoTransferItemCapture,
  type SourceProfileConfirmation,
} from '../../context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-item-capture';
import type { MongoOwnershipArchiveSource } from '../../context/animal-transfer/infrastructure/persistence/mongo/mongo-ownership-archive-source';
import { MongoItemSourceProfileState } from '../../context/animal-transfer/infrastructure/persistence/mongo/mongo-item-source-profile-state';
import { OwnershipArchiveModule } from './ownership-archive.module';
import {
  TRANSFER_EVENT_MODEL,
  TRANSFER_NOTICE_MODEL,
  TRANSFER_REQUEST_MODEL,
  TRANSFER_REQUEST_ITEM_MODEL,
  TRANSFER_REQUEST_CLAIM_MODEL,
  TransferEventSchema,
  TransferNoticeSchema,
  TransferRequestSchema,
  TransferRequestItemSchema,
  TransferRequestClaimSchema,
} from '../../context/animal-transfer/infrastructure/persistence/mongo/transfer-request.schema';
import {
  OWNERSHIP_ARCHIVE_MODEL,
  OwnershipArchiveSchema,
  OWNERSHIP_ARCHIVE_FILE_MODEL,
  OwnershipArchiveFileSchema,
  OWNERSHIP_ARCHIVE_ENTRY_MODEL,
  OwnershipArchiveEntrySchema,
} from '../../context/animal-transfer/infrastructure/persistence/mongo/ownership-archive.schema';
import {
  AnimalOwnershipControlEntity,
  AnimalOwnershipControlSchema,
  AnimalOwnershipPeriodEntity,
  AnimalOwnershipPeriodSchema,
} from '../../context/animal-transfer/infrastructure/persistence/mongo/animal-ownership.schema';
import {
  ITEM_COPY_RECORD_MODEL,
  ItemCopyRecordSchema,
} from '../../context/animal-transfer/infrastructure/persistence/mongo/transfer-item-copy-record.schema';
import {
  OWNERSHIP_ARCHIVE_MEDIA_REGISTRATION_MODEL,
  OwnershipArchiveMediaRegistrationSchema,
} from '../../context/animal-transfer/infrastructure/persistence/mongo/ownership-archive-media-registration.schema';
import {
  UserEntity,
  UserSchema,
} from '../../context/user/infrastructure/persistence/mongo/user.schema';

type SourceProfiles = ItemSourceProfileReader &
  SourceProfileConfirmation['profiles'];
type CaptureCopyEvidence = Readonly<{
  reader: ItemSourceRetentionReader & ItemFixedSourceReader;
  profiles: SourceProfiles | 'application';
  expectedBucketOwner: string;
  now: () => Date;
  destinationAccreditations?: ItemHistoricalPutDestinationAccreditationReader;
}>;

export type CapturePutVersionEvidence = Readonly<{
  clients: ConstructorParameters<typeof AwsPutVersionEvidencePublication>[1];
  configuration: ConstructorParameters<
    typeof AwsPutVersionEvidencePublication
  >[2];
  history?: ConstructorParameters<
    typeof AwsPutVersionEvidenceReconciliation
  >[1];
  now?: () => Date;
}>;

export const ITEM_HISTORICAL_PUT_DISPATCHER_FACTORY = Symbol(
  'ItemHistoricalPutDispatcherFactory',
);
export type ItemHistoricalPutDispatcherFactory = (
  dispatcherInstanceId: string,
  custody: ItemSourceArtifactReader,
  transport: ItemHistoricalPutTransport,
) => ItemHistoricalPutDispatcher;

export const ITEM_STAGING_PUT_DISPATCHER_FACTORY = Symbol(
  'ItemStagingPutDispatcherFactory',
);
export type ItemStagingPutDispatcherFactory = (
  dispatcherInstanceId: string,
  custody: ItemSourceArtifactReader<ItemStagingPutArtifactSeal>,
  transport: ItemHistoricalPutTransport,
) => ItemStagingPutDispatcher;

export const ITEM_RECIPIENT_FINAL_PUT_DISPATCHER_FACTORY = Symbol(
  'ItemRecipientFinalPutDispatcherFactory',
);
export type ItemRecipientFinalPutDispatcherFactory = (
  dispatcherInstanceId: string,
  custody: ItemSourceArtifactReader<ItemRecipientFinalPutArtifactSeal>,
  transport: ItemHistoricalPutTransport,
) => ItemRecipientFinalPutDispatcher;

export const ITEM_STABLE_CUT_REGISTRAR = Symbol('ItemStableCutRegistrar');
type ProduceAndRegisterItemStableCut =
  MongoTransferItemCapture['produceAndRegisterItemStableCut'];
export type ItemStableCutRegistrar = (
  input: Parameters<ProduceAndRegisterItemStableCut>[0],
) => Promise<
  Awaited<ReturnType<ProduceAndRegisterItemStableCut>> &
    Readonly<{ commitSelection: ItemStableCutAccreditationSelection }>
>;

export const ITEM_OWNERSHIP_CLOSER = Symbol('ItemOwnershipCloser');
type CommitItemOwnership = MongoTransferItemCapture['commitItemOwnership'];
type OwnershipCommitModels = Parameters<CommitItemOwnership>[3];
export type ItemOwnershipCloser = Readonly<{
  commit(
    input: ItemStableCutAccreditationSelection,
  ): ReturnType<CommitItemOwnership>;
  readReceipt: MongoTransferItemCapture['readItemOwnershipCommit'];
  readResumePoint(
    input: Parameters<
      MongoTransferItemCapture['readItemOwnershipResumePoint']
    >[0],
  ): ReturnType<MongoTransferItemCapture['readItemOwnershipResumePoint']>;
}>;

/** Explicit provider composition only. Not imported by the app; no SDK/bootstrap/worker. */
@Module({})
export class TransferItemCaptureModule {
  static register(
    capture: Pick<OwnershipArchiveCapture, 'captureBatch'> | 'application',
    manifestKeys?: Pick<OwnershipArchiveStorage, 'keyFromUrl'> &
      Partial<Pick<ArchiveProjectionUrls, 'urlForKey'>>,
    sourceReader?: ItemHistoricalObjectReader,
    copyEvidence?: CaptureCopyEvidence,
    versionEvidence?: CapturePutVersionEvidence,
    stableCutProducer?: Pick<ItemStableCutEvidenceProducer, 'produce'>,
    ownershipSource?: MongoOwnershipArchiveSource | 'application',
    initialCopies?: InitialItemCopyProgress | InitialPutConfiguration,
    directStorage?: DirectTransferStorage,
  ): DynamicModule {
    if (
      capture !== 'application' &&
      typeof capture?.captureBatch !== 'function'
    )
      throw new Error('An explicit bound capture provider is required');
    const putConfig =
      initialCopies && 'evidenceInputs' in initialCopies
        ? initialCopies
        : undefined;
    if (initialCopies && (!stableCutProducer || !ownershipSource))
      throw new Error(
        'Initial item progress requires copy, stable-cut and ownership providers',
      );
    if (
      putConfig &&
      (!versionEvidence ||
        !sourceReader ||
        !copyEvidence?.destinationAccreditations ||
        typeof putConfig.transport?.prepare !== 'function' ||
        ![
          'requiredThrough',
          'source',
          'historicalDestination',
          'stagingDestination',
          'finalDestination',
        ].every(
          (method) =>
            typeof putConfig.evidenceInputs?.[
              method as keyof typeof putConfig.evidenceInputs
            ] === 'function',
        ))
    )
      throw new Error(
        'Automatic initial copies require dispatch preparation and version evidence',
      );
    if (
      sourceReader !== undefined &&
      (!manifestKeys ||
        typeof sourceReader?.head !== 'function' ||
        typeof sourceReader?.read !== 'function')
    )
      throw new Error(
        'An explicit source reader and manifest resolver are required',
      );
    if (
      stableCutProducer !== undefined &&
      (typeof manifestKeys?.keyFromUrl !== 'function' ||
        typeof manifestKeys.urlForKey !== 'function' ||
        typeof stableCutProducer?.produce !== 'function')
    )
      throw new Error(
        'An explicit stable-cut producer and URL codec are required',
      );
    if (
      ownershipSource !== undefined &&
      (typeof manifestKeys?.keyFromUrl !== 'function' ||
        typeof manifestKeys.urlForKey !== 'function' ||
        (ownershipSource !== 'application' &&
          (typeof ownershipSource?.readItemOwnershipResourceChanges !==
            'function' ||
            typeof ownershipSource?.applyItemOwnershipResourceChanges !==
              'function')))
    )
      throw new Error(
        'An explicit ownership archive source and URL codec are required',
      );

    const preparationProviders: Provider[] = [];
    const preparationExports = [];
    const evidence = copyEvidence && Object.freeze({ ...copyEvidence });
    if (copyEvidence !== undefined) {
      if (
        !manifestKeys ||
        !evidence ||
        typeof evidence.reader?.readSourceRetention !== 'function' ||
        typeof evidence.reader?.readFixedSource !== 'function' ||
        (evidence.profiles !== 'application' &&
          (typeof evidence.profiles?.readCurrentSourceProfile !== 'function' ||
            typeof evidence.profiles?.fenceActiveSourceProfile !==
              'function')) ||
        typeof evidence.now !== 'function' ||
        typeof evidence.expectedBucketOwner !== 'string' ||
        !/^\d{12}$/.test(evidence.expectedBucketOwner)
      )
        throw new Error(
          'Explicit source evidence readers and a profile guard are required',
        );
      const { profiles, now, expectedBucketOwner, destinationAccreditations } =
        evidence;
      preparationProviders.push(
        profiles === 'application'
          ? {
              provide: 'ItemSourceProfiles',
              inject: [getConnectionToken()],
              useFactory: (connection: Connection) => {
                if (!connection.db)
                  throw new Error('The application Mongo database is required');
                return new MongoItemSourceProfileState(connection.db);
              },
            }
          : { provide: 'ItemSourceProfiles', useValue: profiles },
      );
      preparationProviders.push({
        provide: 'ItemSourceProfileConfirmation',
        inject: ['ItemSourceProfiles'],
        useFactory: (
          sourceProfiles: SourceProfiles,
        ): SourceProfileConfirmation =>
          Object.freeze({
            profiles: sourceProfiles,
            now,
            assessment: Object.freeze({ expectedBucketOwner }),
          }),
      });
      if (destinationAccreditations !== undefined) {
        if (
          typeof destinationAccreditations?.readDestinationAccreditation !==
            'function' ||
          (profiles !== 'application' &&
            typeof profiles.readActiveSourceProfile !== 'function')
        )
          throw new Error(
            'Explicit destination accreditation and active source profile readers are required',
          );
        preparationProviders.push(
          {
            provide: ItemHistoricalPutDestinationPreparer,
            inject: ['ItemCopyRecordStore'],
            useFactory: (store: ItemCopyRecordStore) =>
              new ItemHistoricalPutDestinationPreparer(
                store,
                destinationAccreditations,
                now,
              ),
          },
          {
            provide: ITEM_HISTORICAL_PUT_DISPATCHER_FACTORY,
            inject: ['ItemCopyRecordStore', ItemManifestObserver],
            useFactory:
              (
                store: ItemCopyRecordStore,
                observer: ItemManifestObserver,
              ): ItemHistoricalPutDispatcherFactory =>
              (dispatcherInstanceId, custody, transport) =>
                new ItemHistoricalPutDispatcher(
                  dispatcherInstanceId,
                  store,
                  observer,
                  custody,
                  destinationAccreditations,
                  transport,
                ),
          },
        );
        preparationExports.push(
          ItemHistoricalPutDestinationPreparer,
          ITEM_HISTORICAL_PUT_DISPATCHER_FACTORY,
        );
      }
    }
    if (manifestKeys !== undefined) {
      if (typeof manifestKeys?.keyFromUrl !== 'function')
        throw new Error('An explicit manifest key resolver is required');
      const keyFromUrl = manifestKeys.keyFromUrl.bind(manifestKeys);
      preparationProviders.push(
        {
          provide: ItemManifestObserver,
          inject: [
            'ItemCaptureStore',
            ...(evidence ? ['ItemSourceProfiles'] : []),
          ],
          useFactory: (store: ItemCaptureStore, profiles?: SourceProfiles) =>
            new ItemManifestObserver(
              store,
              keyFromUrl,
              evidence && {
                reader: evidence.reader,
                now: evidence.now,
                profiles,
              },
            ),
        },
        {
          provide: ItemManifestPreparer,
          inject: ['ItemCaptureStore', ItemManifestObserver],
          useFactory: (
            store: ItemCaptureStore,
            observer: ItemManifestObserver,
          ) =>
            new ItemManifestPreparer(
              store,
              observer,
              evidence?.expectedBucketOwner,
            ),
        },
      );
      preparationExports.push(ItemManifestPreparer);
      if (manifestKeys.urlForKey !== undefined) {
        if (typeof manifestKeys.urlForKey !== 'function')
          throw new Error('An explicit projection URL codec is required');
        const urlForKey = manifestKeys.urlForKey.bind(manifestKeys);
        const urls = Object.freeze({ keyFromUrl, urlForKey });
        preparationProviders.push({
          provide: ItemRecipientProjectionReader,
          inject: ['ItemCaptureStore'],
          useFactory: (store: ItemCaptureStore & ItemCopyRecordStore) =>
            new ItemRecipientProjectionReader(
              store,
              new ItemRecipientFinalCoverageObserver(store),
              urls,
            ),
        });
        preparationExports.push(ItemRecipientProjectionReader);
        if (stableCutProducer !== undefined) {
          const producer = Object.freeze({
            produce: stableCutProducer.produce.bind(stableCutProducer),
          });
          preparationProviders.push({
            provide: ITEM_STABLE_CUT_REGISTRAR,
            inject: ['ItemCaptureStore'],
            useFactory:
              (
                store: Pick<
                  MongoTransferItemCapture,
                  'produceAndRegisterItemStableCut'
                >,
              ): ItemStableCutRegistrar =>
              async (input) => {
                const registered = await store.produceAndRegisterItemStableCut(
                  input,
                  urls,
                  producer,
                );
                return Object.freeze({
                  ...registered,
                  commitSelection: itemStableCutAccreditationSelection({
                    selection: registered.selection,
                    expectedScopeHash: registered.record.scope.scopeHash,
                    expectedAccreditationHash:
                      registered.record.accreditationHash,
                  }),
                });
              },
          });
          preparationExports.push(ITEM_STABLE_CUT_REGISTRAR);
        }
        if (ownershipSource !== undefined) {
          preparationProviders.push({
            provide: ITEM_OWNERSHIP_CLOSER,
            inject: [
              'ItemCaptureStore',
              getModelToken(UserEntity.name),
              getModelToken(TRANSFER_EVENT_MODEL),
              getModelToken(TRANSFER_NOTICE_MODEL),
              ...(ownershipSource === 'application'
                ? ['OwnershipArchiveSource']
                : []),
            ],
            useFactory: (
              store: Pick<
                MongoTransferItemCapture,
                | 'commitItemOwnership'
                | 'readItemOwnershipCommit'
                | 'readItemOwnershipResumePoint'
              >,
              users: OwnershipCommitModels['users'],
              events: OwnershipCommitModels['events'],
              notices: OwnershipCommitModels['notices'],
              applicationSource?: MongoOwnershipArchiveSource,
            ): ItemOwnershipCloser => {
              const models = Object.freeze({ users, events, notices });
              return Object.freeze<ItemOwnershipCloser>({
                commit: (input) =>
                  store.commitItemOwnership(
                    input,
                    urls,
                    ownershipSource === 'application'
                      ? applicationSource!
                      : ownershipSource,
                    models,
                  ),
                readReceipt: store.readItemOwnershipCommit.bind(store),
                readResumePoint: (input) =>
                  store.readItemOwnershipResumePoint(input, urls),
              });
            },
          });
          preparationExports.push(ITEM_OWNERSHIP_CLOSER);
        }
        if (initialCopies !== undefined) {
          if (putConfig) {
            preparationProviders.push({
              provide: InitialItemPutPreparation,
              inject: [
                'ItemCaptureStore',
                ItemSourceObservationPreparer,
                ItemManifestPreparer,
                ItemHistoricalPutDestinationPreparer,
                ItemStagingPutArtifacts,
                ItemRecipientFinalPutArtifacts,
                ITEM_HISTORICAL_PUT_DISPATCHER_FACTORY,
                ITEM_STAGING_PUT_DISPATCHER_FACTORY,
                ITEM_RECIPIENT_FINAL_PUT_DISPATCHER_FACTORY,
                'ItemSourceProfiles',
              ],
              useFactory: (
                store: MongoTransferItemCapture,
                sources: ItemSourceObservationPreparer,
                manifests: ItemManifestPreparer,
                historicalDestination: ItemHistoricalPutDestinationPreparer,
                stagingArtifacts: ItemStagingPutArtifacts,
                finalArtifacts: ItemRecipientFinalPutArtifacts,
                historical: ItemHistoricalPutDispatcherFactory,
                staging: ItemStagingPutDispatcherFactory,
                final: ItemRecipientFinalPutDispatcherFactory,
                profiles: SourceProfiles,
              ) =>
                new InitialItemPutPreparation(
                  putConfig,
                  copyEvidence!.expectedBucketOwner,
                  profiles,
                  {
                    store,
                    sources,
                    manifests,
                    historicalDestination,
                    stagingArtifacts,
                    finalArtifacts,
                    historical,
                    staging,
                    final,
                  },
                ),
            });
          }
          preparationProviders.push({
            provide: TRANSFER_ACCEPTANCE_PROGRESS,
            inject: [
              'ItemCaptureStore',
              TransferItemCapture,
              ItemManifestPreparer,
              ItemRecipientProjectionReader,
              ITEM_STABLE_CUT_REGISTRAR,
              ITEM_OWNERSHIP_CLOSER,
              ...(putConfig
                ? [
                    AwsPutVersionEvidencePublication,
                    AwsPutVersionEvidenceReconciliation,
                    InitialItemPutPreparation,
                  ]
                : []),
            ],
            useFactory: (
              store: Pick<
                MongoTransferItemCapture,
                | 'readInitialProgress'
                | 'readInitialItemStableCutScope'
                | 'readInitialCopyStage'
                | 'readManifestPage'
              >,
              capture: TransferItemCapture,
              manifest: ItemManifestPreparer,
              projection: ItemRecipientProjectionReader,
              register: ItemStableCutRegistrar,
              close: ItemOwnershipCloser,
              publish?: AwsPutVersionEvidencePublication,
              reconcile?: AwsPutVersionEvidenceReconciliation,
              putPreparation?: InitialItemPutPreparation,
            ) => {
              const copies =
                'prepare' in initialCopies
                  ? initialCopies
                  : new InitialItemCopyExecution(store, putPreparation!, {
                      publish: publish!.publish.bind(publish),
                      reconcileAndRecord:
                        reconcile!.reconcileAndRecord.bind(reconcile),
                    });
              return new InitialTransferItemProgress(
                {
                  readInitialProgress: store.readInitialProgress.bind(store),
                  readStableCutScope: (selection) =>
                    store.readInitialItemStableCutScope(selection, urls),
                },
                capture,
                manifest,
                copies,
                projection,
                register,
                close,
              );
            },
          });
          preparationExports.push(TRANSFER_ACCEPTANCE_PROGRESS);
        }
      }
    }
    if (sourceReader !== undefined) {
      const reader = Object.freeze({
        head: sourceReader.head.bind(sourceReader),
        read: sourceReader.read.bind(sourceReader),
      });
      preparationProviders.push({
        provide: ItemSourceObservationPreparer,
        inject: ['ItemCaptureStore', ItemManifestObserver],
        useFactory: (store: ItemCaptureStore, manifest: ItemManifestObserver) =>
          new ItemSourceObservationPreparer(
            store,
            new ItemHistoricalCopyObserver(store, reader),
            manifest,
          ),
      });
      preparationExports.push(ItemSourceObservationPreparer);
    }
    if (versionEvidence) {
      const { clients, configuration, history, now } = versionEvidence;
      const objectVersions = Object.freeze({
        bucket: configuration.notificationArchive.sourceBucket,
        expectedBucketOwner:
          configuration.notificationArchive.sourceBucketOwner,
      });
      const versionReader = new AwsItemHistoricalObjectReader(
        clients.objectVersions,
        objectVersions,
      );
      preparationProviders.push(
        {
          provide: AwsPutVersionEvidencePublication,
          inject: ['ItemCopyRecordStore'],
          useFactory: (store: ItemCopyRecordStore) =>
            new AwsPutVersionEvidencePublication(
              new PutVersionAuditSelectionReader(store, history),
              clients,
              configuration,
              now,
            ),
        },
        {
          provide: AwsPutVersionEvidenceReconciliation,
          inject: ['ItemCopyRecordStore'],
          useFactory: (store: ItemCopyRecordStore) =>
            new AwsPutVersionEvidenceReconciliation(
              store,
              history,
              clients.evidenceArchive,
              clients.objectVersions,
              {
                evidenceArchive: configuration.evidenceArchive,
                objectVersions,
              },
              now,
            ),
        },
        {
          provide: ItemStagingPutArtifacts,
          inject: ['ItemCopyRecordStore'],
          useFactory: (store: ItemCopyRecordStore) =>
            new ItemStagingPutArtifacts(store, versionReader, now),
        },
        {
          provide: ItemRecipientFinalPutArtifacts,
          inject: ['ItemCopyRecordStore'],
          useFactory: (store: ItemCopyRecordStore) =>
            new ItemRecipientFinalPutArtifacts(store, versionReader, now),
        },
        {
          provide: ITEM_STAGING_PUT_DISPATCHER_FACTORY,
          inject: ['ItemCopyRecordStore', ItemStagingPutArtifacts],
          useFactory:
            (
              store: ItemCopyRecordStore,
              artifacts: ItemStagingPutArtifacts,
            ): ItemStagingPutDispatcherFactory =>
            (dispatcherInstanceId, custody, transport) =>
              new ItemStagingPutDispatcher(
                dispatcherInstanceId,
                store,
                artifacts,
                custody,
                transport,
              ),
        },
        {
          provide: ITEM_RECIPIENT_FINAL_PUT_DISPATCHER_FACTORY,
          inject: ['ItemCopyRecordStore', ItemRecipientFinalPutArtifacts],
          useFactory:
            (
              store: ItemCopyRecordStore,
              artifacts: ItemRecipientFinalPutArtifacts,
            ): ItemRecipientFinalPutDispatcherFactory =>
            (dispatcherInstanceId, custody, transport) =>
              new ItemRecipientFinalPutDispatcher(
                dispatcherInstanceId,
                store,
                artifacts,
                custody,
                transport,
              ),
        },
      );
      preparationExports.push(
        AwsPutVersionEvidencePublication,
        AwsPutVersionEvidenceReconciliation,
        ItemStagingPutArtifacts,
        ITEM_STAGING_PUT_DISPATCHER_FACTORY,
        ItemRecipientFinalPutArtifacts,
        ITEM_RECIPIENT_FINAL_PUT_DISPATCHER_FACTORY,
      );
    }
    if (directStorage) {
      if (ownershipSource !== 'application' || !manifestKeys?.urlForKey)
        throw new Error(
          'Direct S3 acceptance requires the application ownership source and URL codec',
        );
      const urls: ArchiveProjectionUrls = {
        keyFromUrl: manifestKeys.keyFromUrl.bind(manifestKeys),
        urlForKey: manifestKeys.urlForKey.bind(manifestKeys),
      };
      preparationProviders.push({
        provide: TRANSFER_ACCEPTANCE_PROGRESS,
        inject: [
          'ItemCaptureStore',
          TransferItemCapture,
          ItemManifestPreparer,
          'OwnershipArchiveSource',
          getModelToken(UserEntity.name),
          getModelToken(TRANSFER_EVENT_MODEL),
          getModelToken(TRANSFER_NOTICE_MODEL),
          ManualGenealogyTransfer,
          MongoManualRelatives,
          MongoFamilyBranches,
          MongoRegisteredGenealogy,
          MongoGenealogyRequests,
          MongoCalendarEvents,
          MongoAnimalWeights,
          MongoDeworming,
        ],
        useFactory: (
          store: MongoTransferItemCapture,
          capture: TransferItemCapture,
          manifests: ItemManifestPreparer,
          source: MongoOwnershipArchiveSource,
          users: OwnershipCommitModels['users'],
          events: OwnershipCommitModels['events'],
          notices: OwnershipCommitModels['notices'],
          genealogy: ManualGenealogyTransfer,
          genealogyStore: MongoManualRelatives,
          familyBranches: MongoFamilyBranches,
          registeredGenealogy: MongoRegisteredGenealogy,
          genealogyRequests: MongoGenealogyRequests,
          calendar: MongoCalendarEvents,
          weights: MongoAnimalWeights,
          deworming: MongoDeworming,
        ) =>
          new DirectTransferItemProgress(
            {
              readInitialProgress: store.readInitialProgress.bind(store),
              readDirectCopies: (input) => store.readDirectCopies(input, urls),
              saveDirectCopy: store.saveDirectCopy.bind(store),
              commitDirectOwnership: async (input, archive) => {
                const cut = await genealogy.prepare(
                  archiveDefinitionOnly(archive),
                  directStorage,
                );
                const dewormingCut = await deworming.prepareTransfer(
                  archiveDefinitionOnly(archive),
                  directStorage,
                );
                return store.commitDirectOwnership(
                  input,
                  urls,
                  source,
                  { users, events, notices },
                  async (definition, at, session, connection) => {
                    await genealogyStore.commitCut(
                      cut,
                      definition,
                      at,
                      session,
                      connection,
                    );
                    await registeredGenealogy.captureForPeriod(
                      definition,
                      session,
                      connection,
                    );
                    await familyBranches.captureForPeriod(
                      definition,
                      session,
                      connection,
                    );
                    await genealogyRequests.closeForOwnershipChange(
                      definition.animalId,
                      at,
                      session,
                      connection,
                    );
                    await calendar.copyForOwnershipChange(
                      definition,
                      at,
                      session,
                      connection,
                    );
                    await weights.captureForPeriod(
                      definition,
                      at,
                      session,
                      connection,
                    );
                    await deworming.commitTransfer(
                      dewormingCut,
                      definition,
                      at,
                      session,
                      connection,
                    );
                  },
                );
              },
            },
            capture,
            manifests,
            directStorage,
          ),
      });
      preparationExports.push(TRANSFER_ACCEPTANCE_PROGRESS);
    }
    const models = [
      { name: ITEM_COPY_RECORD_MODEL, schema: ItemCopyRecordSchema },
      {
        name: OWNERSHIP_ARCHIVE_MEDIA_REGISTRATION_MODEL,
        schema: OwnershipArchiveMediaRegistrationSchema,
      },
      { name: TRANSFER_REQUEST_MODEL, schema: TransferRequestSchema },
      { name: TRANSFER_REQUEST_ITEM_MODEL, schema: TransferRequestItemSchema },
      {
        name: TRANSFER_REQUEST_CLAIM_MODEL,
        schema: TransferRequestClaimSchema,
      },
      { name: OWNERSHIP_ARCHIVE_MODEL, schema: OwnershipArchiveSchema },
      {
        name: OWNERSHIP_ARCHIVE_FILE_MODEL,
        schema: OwnershipArchiveFileSchema,
      },
      {
        name: OWNERSHIP_ARCHIVE_ENTRY_MODEL,
        schema: OwnershipArchiveEntrySchema,
      },
      {
        name: AnimalOwnershipControlEntity.name,
        schema: AnimalOwnershipControlSchema,
      },
      {
        name: AnimalOwnershipPeriodEntity.name,
        schema: AnimalOwnershipPeriodSchema,
      },
      ...(ownershipSource === undefined
        ? []
        : [
            { name: UserEntity.name, schema: UserSchema },
            { name: TRANSFER_EVENT_MODEL, schema: TransferEventSchema },
            { name: TRANSFER_NOTICE_MODEL, schema: TransferNoticeSchema },
          ]),
    ].map(({ name, schema }) => {
      const cloned = schema.clone();
      cloned.set('autoCreate', false);
      cloned.set('autoIndex', false);
      return { name, schema: cloned };
    });
    return {
      module: TransferItemCaptureModule,
      imports: [
        MongooseModule.forFeature(models),
        ...(directStorage
          ? [
              ManualGenealogyStorageModule,
              CalendarStorageModule,
              AnimalWeightStorageModule,
              DewormingStorageModule,
            ]
          : []),
        ...(capture === 'application' || ownershipSource === 'application'
          ? [OwnershipArchiveModule]
          : []),
      ],
      providers: [
        TransferItemCapture,
        { provide: 'ItemCaptureStore', useClass: MongoTransferItemCapture },
        { provide: 'ItemCopyRecordStore', useExisting: 'ItemCaptureStore' },
        capture === 'application'
          ? directStorage
            ? {
                provide: 'ItemCaptureBatch',
                inject: [OwnershipArchiveCapture, 'ItemCopyRecordStore'],
                useFactory: (
                  application: OwnershipArchiveCapture,
                  store: MongoTransferItemCapture,
                ) => ({
                  captureBatch: (
                    id: string,
                    expectation: Parameters<
                      OwnershipArchiveCapture['captureBatch']
                    >[1],
                  ) =>
                    application.captureBatch(id, expectation, {
                      assertPeriod: (archive) =>
                        store.readDirectCapturePeriod(archive),
                      inheritedSource: async (archive, key) => {
                        if (!isReservedArchiveGenerationKey(key))
                          return undefined;
                        const fixed = await store.readDirectSource(
                          archive,
                          key,
                        );
                        const observed = await directStorage.readSource(
                          key,
                          fixed.revision,
                        );
                        if (observed.sha256 !== fixed.sha256)
                          throw new ConflictError(
                            'The inherited direct source content changed',
                          );
                        return fixed.revision;
                      },
                    }),
                }),
              }
            : {
                provide: 'ItemCaptureBatch',
                useExisting: OwnershipArchiveCapture,
              }
          : {
              provide: 'ItemCaptureBatch',
              useValue: Object.freeze({
                captureBatch: capture.captureBatch.bind(capture),
              }),
            },
        ...preparationProviders,
      ],
      exports: [
        TransferItemCapture,
        'ItemCopyRecordStore',
        ...preparationExports,
      ],
    };
  }
}
