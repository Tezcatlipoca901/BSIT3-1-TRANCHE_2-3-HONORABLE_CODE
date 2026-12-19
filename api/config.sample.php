<?php
/*  Database settings.
    Copy this file to  api/config.local.php  and put your own MySQL password there.
    config.local.php is ignored by git, so your password never gets pushed.          */
return [
    'db_host' => '127.0.0.1',
    'db_port' => 3306,
    'db_name' => 'waypointgo',
    'db_user' => 'root',
    'db_pass' => '',          // Laragon's default root password is empty
];
