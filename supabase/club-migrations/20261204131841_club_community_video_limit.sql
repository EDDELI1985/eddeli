update storage.buckets
set file_size_limit = 52428800
where id = 'club-community-videos'
  and file_size_limit < 52428800;
