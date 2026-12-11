-- Suspend only the automatic new-booking dispatch to WhatsEli.
alter table public.estudio_reservas disable trigger eli_queue_studio_booking_notice;
select cron.alter_job(jobid, active => false) from cron.job where jobname = 'eli-studio-booking-notices';
