create table if not exists doc (key text primary key, value text not null, used integer not null default (unixepoch()));
create table if not exists draft (pr text primary key, value text not null);
create table if not exists mark (id integer primary key, at integer not null default (unixepoch()), pr text not null, code text not null, what text not null, note text);
create table if not exists scar (pr text primary key, approved integer not null, next integer, found text);
create table if not exists guess (pr text not null, code text not null, facts text not null, approve integer not null, sure real not null, looked integer not null default 0, approved integer, decided integer, primary key (pr, code));
create table if not exists weighed (pr text not null, code text not null, title text not null, first text not null, said text not null, truer text, at integer not null default (unixepoch('subsec') * 1000), primary key (pr, code));
create table if not exists door (name text primary key collate nocase, owners text not null, code integer not null, key text not null unique, seen integer);
create table if not exists suggestion (id integer primary key, at integer not null default (unixepoch()), door text not null collate nocase, pr text not null, code text not null, path text not null, line integer not null, quote text not null, text text not null, why text not null, state text not null default 'waiting');
create table if not exists permission (id integer primary key, at integer not null default (unixepoch()), door text not null collate nocase, what text not null, exactly text not null, why text not null, state text not null default 'waiting');
