fork and inline the grapes-mjml plugin

Add support for <mj-table> & <mj-invoice> by creating new <mj-td>, <mj-th>, <mj-tbody>, <mj-thead>, & <mj-tfoot> mjml tags that that replace <td>, <th>, <tbody>, <thead>, & <tfoot> at load time and swapped back when the document is saved or read

create a mixin for mj-table and mj-invoice that adds a 'datatable' class at render time

import html-to-text to convert the html output as text

add a code-view mode that works like the mjml editor (or reuses it)

add basic auth to create user accounts

a user settings page for managing user details

add the ability to save documents to a server db. It should keep multiple versions of the mjml document so users can revert to a previous version and a "published" versions of html.

a quicksave option should push changes via websocket to the latest mjml version while editing.

also use automerge to allow multi-person edit

add a way to test links in the html vor validity.

add a way to send emails via mailchimp including importing recipient lists
