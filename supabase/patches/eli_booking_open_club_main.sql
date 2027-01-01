-- Only the Club booking route, with tickets verified by the existing entry service.
-- Keep existing synthetic chats, room permissions and the closed Estudio route.
alter table private.eli_cita
 add constraint eli_cita_solo_club check (source='club'),
 drop constraint eli_cita_solo_piloto;
notify pgrst,'reload schema';
