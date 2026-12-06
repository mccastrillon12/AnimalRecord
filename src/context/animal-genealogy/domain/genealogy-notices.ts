import { v5 as uuidFromKey } from 'uuid';
import type {
  GenealogyNoticeType,
  NotificationRecord,
} from '../../notification/domain/notification';
import {
  GENEALOGY_PUSH_PROTOCOL,
  GENEALOGY_RECEIVED_NOTICE,
  type PushOutbox,
} from '../../notification/domain/notification-push';
import type {
  GenealogyParticipant,
  GenealogyRequest,
} from './genealogy-request';

function notice(
  request: GenealogyRequest,
  participant: GenealogyParticipant,
  type: GenealogyNoticeType,
  title: string,
  text: string,
  at: string,
): NotificationRecord {
  return {
    _id: uuidFromKey(
      `https://animalrecord.app/genealogy/notice/${request._id}/${type}`,
      uuidFromKey.URL,
    ),
    userId: participant.ownerId,
    animalId: participant.animalId,
    genealogyRequestId: request._id,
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

export function receivedGenealogyNotice(request: GenealogyRequest) {
  const child = request.familyChild?.member;
  const partner = request.familyPartner;
  const received = notice(
    request,
    request.target,
    GENEALOGY_RECEIVED_NOTICE,
    partner
      ? 'Solicitud para completar una rama familiar'
      : child
        ? request.familyChild?.partnerRequestId
          ? 'Solicitud para confirmar una cría'
          : 'Solicitud para agregar una cría'
        : 'Solicitud de parentesco',
    partner
      ? partner.inviteChildrenSeparately
        ? `¿Confirmas a ${request.target.name} como segundo progenitor en la rama de ${request.source.name}? Cada cría se confirmará con su propia solicitud.`
        : `¿Confirmas a ${request.target.name} como segundo progenitor en la rama de ${request.source.name}? Consulta las crías en la solicitud.`
      : child
        ? `¿Confirmas que ${child.name} es cría de ${request.source.name} y ${request.target.name}?`
        : `¿Confirmas que ${request.target.name} es ${roles[request.relationship]} de ${request.source.name}?`,
    request.createdAt,
  );
  const outbox: PushOutbox = {
    _id: uuidFromKey(
      `https://animalrecord.app/genealogy/outbox/${received._id}`,
      uuidFromKey.URL,
    ),
    pushProtocol: GENEALOGY_PUSH_PROTOCOL,
    genealogyRequestId: request._id,
    userId: received.userId,
    notificationId: received._id,
    status: 'PENDING',
    revision: 0,
    attempts: 0,
    createdAt: received.createdAt,
  };
  return { received, outbox };
}

export function genealogyResolutionNotices(
  request: GenealogyRequest,
  status: GenealogyRequest['status'],
  at: string,
): NotificationRecord[] {
  const { source, target } = request;
  const child = request.familyChild?.member;
  const partner = request.familyPartner;
  const subject = partner
    ? `agregar a ${target.name} como segundo progenitor en la rama de ${source.name}`
    : child
      ? `agregar a ${child.name} como cría de ${source.name} y ${target.name}`
      : `enlazar a ${source.name} y ${target.name}`;
  if (status === 'EXPIRED')
    return [
      notice(
        request,
        source,
        'ANIMAL_GENEALOGY_EXPIRED',
        'Solicitud de parentesco vencida',
        `Venció el plazo para ${subject}. La solicitud quedó sin respuesta.`,
        at,
      ),
    ];
  if (status !== 'ACCEPTED' && status !== 'REJECTED') return [];

  const accepted = status === 'ACCEPTED';
  const label = accepted ? 'aceptada' : 'rechazada';
  return [
    notice(
      request,
      source,
      accepted ? 'ANIMAL_GENEALOGY_ACCEPTED' : 'ANIMAL_GENEALOGY_REJECTED',
      `Solicitud de parentesco ${label}`,
      partner
        ? `El otro tutor ${accepted ? 'aceptó' : 'rechazó'} ${subject}.`
        : child
          ? `El otro tutor ${accepted ? 'aceptó' : 'rechazó'} agregar a ${child.name} a la rama.`
          : `El otro tutor ${accepted ? 'aceptó' : 'rechazó'} el vínculo entre ${source.name} y ${target.name}.`,
      at,
    ),
    notice(
      request,
      target,
      accepted
        ? 'ANIMAL_GENEALOGY_RESPONSE_ACCEPTED'
        : 'ANIMAL_GENEALOGY_RESPONSE_REJECTED',
      `Solicitud de parentesco ${label}`,
      partner
        ? `${accepted ? 'Aceptaste' : 'Rechazaste'} ${subject}.`
        : child
          ? `${accepted ? 'Aceptaste' : 'Rechazaste'} agregar a ${child.name} a la rama.`
          : `${accepted ? 'Aceptaste' : 'Rechazaste'} el vínculo entre ${source.name} y ${target.name}.`,
      at,
    ),
  ];
}
