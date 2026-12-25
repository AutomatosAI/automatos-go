// The approval sheet a push opens (PRD-268 §6.11.4, §6.12.5, US-G08), wired (the state, the read
// and the lines are push-sheet.ts's): mounted once beside push (PushRoot), over whatever screen the
// tap opened, in every layout. It reads the grant's ApprovalView@1 (api.ts) and shows the US-G08
// sheet (ApprovalSheet.tsx) with a tool approval's own answers: Approve & run behind Face ID (the
// cards' grantToolGated, from src/step-up) and Deny never gated (denyCall); or, for a Mission plan
// (`kind` 'plan', from its push or its inbox row), the plan card's: Approve & run behind Face ID
// and Reject asking its reason in place. Each opening mounts a sheet of its own, drawn once its view
// was read and no other sheet is on screen (../ui/sheets-up.ts): one can open while it is read, and
// an iPhone would refuse this one for good. Once the server agreed it closes and says what the
// click did, in the card's words, and what the answer changed is read again (changedByAnswer); an
// answer that comes back when a newer sheet is up leaves that one open. A view that cannot be read
// (gone, refused, offline), or that has nothing left to answer (decided, lapsed), says one line and
// closes. It lives as long as the signed-in session, and leaves no grant for the next. Only for a
// role that may approve; the thread's card stays the record (D30). Memory only.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { useAppSession } from '../app-state/session';
import { grantRefusalText, planRefusalText, rejectBody } from '../chat/cards/actions';
import { rejectMission } from '../chat/cards/api';
import { approvePlanGated, grantToolGated } from '../chat/cards/gated';
import { denyCall } from '../chat/cards/grants';
import type { CardOutcome } from '../chat/cards/model';
import { RejectForm } from '../chat/cards/PlanApprovalCard';
import { useCardAccess, useCardRequest, type CardRequest } from '../chat/cards/use-card-request';
import { useStepUp } from '../step-up/use-step-up';
import { useToast } from '../ui';
import { useRoomForSheet } from '../ui/use-sheet-up';
import { ApprovalSheet } from './ApprovalSheet';
import {
  changedByAnswer,
  closingLine,
  nothingToAnswer,
  pushApprovals,
  settledLine,
  sheetViewQuery,
} from './push-sheet';
import type { SheetKind } from './sheet-view';

const REJECTED: CardOutcome = Object.freeze({ state: 'rejected' });

type GrantSheetProps = {
  readonly grantId: string;
  readonly kind: SheetKind;
  readonly opening: number;
  readonly visible: boolean;
};

/**
 * The view, read for this opening while its sheet is up; undefined until then, and once it has
 * nothing left to answer. One that cannot be read, or that stopped waiting, says so and closes; not
 * while an answer of its own is out (`busy`), which a read can overtake.
 */
function useSheetView({ grantId, kind, opening, visible }: GrantSheetProps, busy: boolean) {
  const { client } = useAppSession();
  const toast = useToast();
  const view = useQuery(sheetViewQuery(client, { grantId, opening, visible }));
  const { data, error, isError, isFetching } = view;
  const line = closingLine({ kind, visible, busy, isFetching, isError, error, data });
  useEffect(() => {
    if (line === null) return;
    toast.show(line);
    pushApprovals.close(opening);
  }, [line, opening, toast]);
  return nothingToAnswer(data) && !busy ? undefined : data;
}

/**
 * The sheet's writes: a tool approval's Approve & run behind Face ID and Deny never gated; a Mission
 * plan's Approve & run behind Face ID and Reject with its reason (never gated), the plan card's own.
 */
type SheetAnswers =
  | Readonly<{ kind: 'plan'; allow: () => void; reject: (reason: string) => void }>
  | Readonly<{ kind: 'tool'; allow: () => void; deny: () => void }>;

function useAnswers(grantId: string, kind: SheetKind, request: CardRequest): SheetAnswers {
  const { guard } = useStepUp();
  if (kind === 'plan') {
    return {
      kind,
      allow: () => request.run(approvePlanGated(guard, grantId)),
      reject: (reason: string) => {
        const body = rejectBody(reason);
        if (!body) return;
        request.run(async (client) => {
          await rejectMission(client, grantId, body);
          return REJECTED;
        });
      },
    };
  }
  const id = Number(grantId);
  return {
    kind,
    allow: () => request.run(grantToolGated(guard, id)),
    deny: () => request.run(denyCall(id)),
  };
}

function GrantSheet(props: GrantSheetProps) {
  const { grantId, kind, opening, visible } = props;
  const queryClient = useQueryClient();
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  useEffect(() => {
    if (!visible) setRejecting(false);
  }, [visible]);
  const settled = useCallback(
    (_key: string, outcome: CardOutcome) => {
      pushApprovals.close(opening);
      toast.show(settledLine(kind, outcome));
      void queryClient.invalidateQueries({
        predicate: (query) => changedByAnswer(query.queryKey),
      });
    },
    [kind, opening, queryClient, toast],
  );
  const refusal = kind === 'plan' ? planRefusalText : grantRefusalText;
  const request = useCardRequest(`push-approval:${grantId}`, settled, refusal);
  const answers = useAnswers(grantId, kind, request);
  const view = useSheetView(props, request.busy);
  const room = useRoomForSheet(view !== undefined);
  if (!view || !room) return null;
  const close = () => {
    setRejecting(false);
    pushApprovals.close(opening);
  };
  const onRefuse = answers.kind === 'plan' ? () => setRejecting(true) : answers.deny;
  const refuseForm =
    rejecting && answers.kind === 'plan' ? (
      <RejectForm request={request} onCancel={() => setRejecting(false)} onReject={answers.reject} />
    ) : undefined;
  return (
    <ApprovalSheet
      visible={visible}
      onClose={close}
      view={view}
      kind={kind}
      busy={request.busy}
      error={request.error}
      onAllow={answers.allow}
      onRefuse={onRefuse}
      refuseForm={refuseForm}
    />
  );
}

export function PushApprovalSheet() {
  const sheet = useSyncExternalStore(pushApprovals.subscribe, pushApprovals.current);
  const access = useCardAccess('approve');
  // mounted and unmounted with the session: what an earlier one opened, however late its tap was
  // looked up, is not this person's, or this workspace's, to answer
  const [earlier] = useState(() => pushApprovals.current().opening);
  useEffect(() => () => pushApprovals.reset(), []);
  if (sheet.grantId === null || sheet.opening <= earlier || !access.canAct) return null;
  // a tool approval's id is its grant's row number; anything else is no grant to answer
  if (sheet.kind === 'tool' && !Number.isInteger(Number(sheet.grantId))) return null;
  return (
    <GrantSheet
      key={sheet.opening}
      grantId={sheet.grantId}
      kind={sheet.kind}
      opening={sheet.opening}
      visible={sheet.visible}
    />
  );
}
