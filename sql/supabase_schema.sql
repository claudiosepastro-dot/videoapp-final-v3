-- Create tables for Video App

-- Enable UUID extension if not enabled
create extension if not exists "uuid-ossp";

-- Videos Table
create table videos (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users not null,
  prompt text not null,
  video_url text,
  task_id text,
  status text default 'pending', -- pending, completed, failed
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- RLS Policies
alter table videos enable row level security;

create policy "Users can insert their own videos" 
  on videos for insert 
  with check (auth.uid() = user_id);

create policy "Users can view their own videos" 
  on videos for select 
  using (auth.uid() = user_id);

create policy "Users can update their own videos" 
  on videos for update
  using (auth.uid() = user_id);
