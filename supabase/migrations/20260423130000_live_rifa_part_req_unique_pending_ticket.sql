-- Un solo pendiente por (sesión, número de boleto): evita que dos espectadores pidan el mismo # a la vez.

create unique index if not exists live_rifa_part_pending_session_ticket_uniq
    on public.live_rifa_participation_requests (session_id, ticket_number)
    where (status = 'pending' and ticket_number is not null);
