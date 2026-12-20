import { v5 as uuidFromKey } from 'uuid';
import {
  GENEALOGY_PARTIAL_APPROVAL_NOTICE,
  GENEALOGY_ADDITION_NOTICE,
  type GenealogyNoticeType,
  type NotificationRecord,
} from '../../notification/domain/notification';
import {
  GENEALOGY_PUSH_PROTOCOL,
  GENEALOGY_ADDITION_PUSH_PROTOCOL,
  GENEALOGY_DECISION_PUSH_PROTOCOL,
  GENEALOGY_RECEIVED_NOTICE,
  type PushOutbox,
} from '../../notification/domain/notification-push';
import {
  genealogyApprovers,
  genealogyInitiator,
  type GenealogyParticipant,
  type GenealogyRequest,
} from './genealogy-request';

function notice(
  request: GenealogyRequest,
  participant: GenealogyParticipant,
  type: GenealogyNoticeType,
  title: string,
  text: string,
  at: string,
  keySuffix = '',
): NotificationRecord {
  return {
    _id: uuidFromKey(
      `https://animalrecord.app/genealogy/notice/${request._id}/${type}${keySuffix}`,
      uuidFromKey.URL,
    ),
    userId: participant.ownerId,
    animalId: participant.animalId,
    genealogyRequestId: request._id,
    ...(request.relationship === 'SIBLING' && {
      genealogySibling: {
        relationship: 'SIBLING',
        sourceName: request.source.name,
        targetName: request.target.name,
      },
    }),
    type,
    itemIds: [],
    title,
    text,
    createdAt: at,
  };
}

const roles = {
  FATHER: 'padre',
  MOTHER: 'madre',
  PARENT: 'progenitor o progenitora',
  CHILD: 'cría',
  SIBLING: 'hermano o hermana',
  PARTNER: 'pareja',
} as const;

function proposedParents(request: GenealogyRequest) {
  const { source, target, familyChild } = request;
  if (familyChild?.partner === null)
    return familyChild.initiatedByChild ? target.name : source.name;
  const second =
    familyChild?.partner?.type === 'MANUAL'
      ? familyChild.partner.name
      : target.name;
  return source.name + ' y ' + second;
}

export function receivedGenealogyNotice(
  request: GenealogyRequest,
  recipient = request.target,
) {
  const child = request.familyChild?.member;
  const partner = request.familyPartner;
  const candidateName = partner?.manualCandidate?.name ?? request.target.name;
  const received = notice(
    request,
    recipient,
    GENEALOGY_RECEIVED_NOTICE,
    partner
      ? 'Solicitud para completar una rama familiar'
      : child
        ? request.familyChild?.partnerRequestId
          ? 'Solicitud para confirmar una cría'
          : 'Solicitud para agregar una cría'
        : request.relationship === 'SIBLING'
          ? `Vincular a ${request.source.name} y ${request.target.name} como hermanos`
          : 'Solicitud de parentesco',
    partner
      ? partner.inviteChildrenSeparately
        ? `¿Confirmas a ${candidateName} como segundo progenitor en la rama de ${request.source.name}? Cada cría se confirmará con su propia solicitud.`
        : partner.initiatorAnimalId
          ? `¿Confirmas a ${candidateName} como pareja de ${request.source.name} y como progenitor de ${partner.children[0].name}?`
          : `¿Confirmas a ${candidateName} como segundo progenitor en la rama de ${request.source.name}? Consulta las crías en la solicitud.`
      : child
        ? `¿Confirmas que ${child.name} es cría de ${proposedParents(request)}?`
        : `¿Confirmas que ${request.target.name} es ${roles[request.relationship]} de ${request.source.name}?`,
    request.createdAt,
    recipient.animalId !== request.target.animalId
      ? `/${recipient.animalId}`
      : '',
  );
  return {
    received,
    outbox: genealogyOutbox(received, GENEALOGY_PUSH_PROTOCOL),
  };
}

export function genealogyOutbox(
  notice: NotificationRecord,
  pushProtocol:
    | typeof GENEALOGY_PUSH_PROTOCOL
    | typeof GENEALOGY_DECISION_PUSH_PROTOCOL
    | typeof GENEALOGY_ADDITION_PUSH_PROTOCOL,
): PushOutbox {
  return {
    _id: uuidFromKey(
      `https://animalrecord.app/genealogy/outbox/${notice._id}`,
      uuidFromKey.URL,
    ),
    pushProtocol,
    ...(notice.genealogyRequestId && {
      genealogyRequestId: notice.genealogyRequestId,
    }),
    userId: notice.userId,
    notificationId: notice._id,
    status: 'PENDING',
    revision: 0,
    attempts: 0,
    createdAt: notice.createdAt,
  };
}

export function siblingLinkedNotice(sourceName: string, targetName: string) {
  return {
    title: 'Vínculo de hermanos establecido',
    text: `${sourceName} y ${targetName} ahora son hermanos.`,
  };
}

export function directSiblingNotice(
  actorId: string,
  animalId: string,
  relativeAnimalId: string,
  linkId: string,
  at: string,
  sourceName: string,
  targetName: string,
): NotificationRecord {
  return {
    _id: uuidFromKey(`genealogy-siblings/${linkId}/${at}`, uuidFromKey.URL),
    userId: actorId,
    animalId,
    type: GENEALOGY_ADDITION_NOTICE,
    genealogyAddition: {
      relationship: 'SIBLING',
      relativeAnimalId,
      sourceName,
      targetName,
    },
    itemIds: [],
    ...siblingLinkedNotice(sourceName, targetName),
    createdAt: at,
  };
}

export function genealogyPartialApprovalNotice(
  request: GenealogyRequest,
  approverId: string,
  responderName: string | null,
  at: string,
): NotificationRecord {
  return {
    ...notice(
      request,
      genealogyInitiator(request),
      GENEALOGY_PARTIAL_APPROVAL_NOTICE,
      'Aprobación de parentesco recibida',
      'Un tutor aceptó la propuesta. Todavía faltan aprobaciones.',
      at,
      `/${approverId}`,
    ),
    responderName,
  };
}

export function genealogyResolutionNotices(
  request: GenealogyRequest,
  status: GenealogyRequest['status'],
  at: string,
): NotificationRecord[] {
  const { source, target } = request;
  const initiator = genealogyInitiator(request);
  const child = request.familyChild?.member;
  const partner = request.familyPartner;
  const candidateName = partner?.manualCandidate?.name ?? target.name;
  const subject = partner
    ? partner.processId
      ? `confirmar a ${candidateName} como progenitor de ${partner.children[0].name}`
      : `agregar a ${candidateName} como segundo progenitor en la rama de ${source.name}`
    : child
      ? `agregar a ${child.name} como cría de ${proposedParents(request)}`
      : `enlazar a ${source.name} y ${target.name}`;
  if (status === 'EXPIRED')
    return [
      notice(
        request,
        initiator,
        'ANIMAL_GENEALOGY_EXPIRED',
        'Solicitud de parentesco vencida',
        `Venció el plazo para ${subject}. La solicitud quedó sin respuesta.`,
        at,
      ),
    ];
  if (status !== 'ACCEPTED' && status !== 'REJECTED') return [];

  const accepted = status === 'ACCEPTED';
  const label = accepted ? 'aceptada' : 'rechazada';
  const sibling = request.relationship === 'SIBLING';
  const siblingResult =
    sibling && accepted && siblingLinkedNotice(source.name, target.name);
  const approvers = genealogyApprovers(request);
  if (approvers) {
    const title = `Propuesta de parentesco ${label}`;
    const text = accepted
      ? `Todos los tutores requeridos confirmaron la propuesta de ${subject}.`
      : `La propuesta de ${subject} fue rechazada.`;
    return [
      {
        ...notice(
          request,
          initiator,
          accepted ? 'ANIMAL_GENEALOGY_ACCEPTED' : 'ANIMAL_GENEALOGY_REJECTED',
          title,
          text,
          at,
        ),
        responderName: request.responderName ?? null,
      },
      ...approvers.map((recipient) =>
        notice(
          request,
          recipient,
          accepted
            ? 'ANIMAL_GENEALOGY_RESPONSE_ACCEPTED'
            : 'ANIMAL_GENEALOGY_RESPONSE_REJECTED',
          title,
          text,
          at,
          `/${recipient.animalId}`,
        ),
      ),
    ];
  }
  return [
    {
      ...notice(
        request,
        source,
        accepted ? 'ANIMAL_GENEALOGY_ACCEPTED' : 'ANIMAL_GENEALOGY_REJECTED',
        siblingResult
          ? siblingResult.title
          : `Solicitud de parentesco ${label}`,
        siblingResult
          ? siblingResult.text
          : partner
            ? `El otro tutor ${accepted ? 'aceptó' : 'rechazó'} ${subject}.`
            : child
              ? `El otro tutor ${accepted ? 'aceptó' : 'rechazó'} agregar a ${child.name} a la rama.`
              : `El otro tutor ${accepted ? 'aceptó' : 'rechazó'} el vínculo entre ${source.name} y ${target.name}.`,
        at,
      ),
      responderName: request.responderName ?? null,
    },
    notice(
      request,
      target,
      accepted
        ? 'ANIMAL_GENEALOGY_RESPONSE_ACCEPTED'
        : 'ANIMAL_GENEALOGY_RESPONSE_REJECTED',
      siblingResult ? siblingResult.title : `Solicitud de parentesco ${label}`,
      siblingResult
        ? siblingResult.text
        : partner
          ? `${accepted ? 'Aceptaste' : 'Rechazaste'} ${subject}.`
          : child
            ? `${accepted ? 'Aceptaste' : 'Rechazaste'} agregar a ${child.name} a la rama.`
            : `${accepted ? 'Aceptaste' : 'Rechazaste'} el vínculo entre ${source.name} y ${target.name}.`,
      at,
    ),
  ];
}
