import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDocument } from '../src/content/seed.js';
import { draftIssue, prepareEditorDraft } from '../src/admin/draft-validation.js';

test('saving ignores empty print-format lines without changing the in-memory draft', () => {
 const document=createSeedDocument();
 const original=[...document.artworks[0].translations.fr.formats];
 document.artworks[0].translations.fr.formats=[...original,'','  '];
 const prepared=prepareEditorDraft(document);
 assert.deepEqual(prepared.artworks[0].translations.fr.formats,original);
 assert.equal(document.artworks[0].translations.fr.formats.length,original.length+2);
 assert.equal(draftIssue(prepared),null);
});

test('a missing translated field identifies the artwork and accessible field to correct', () => {
 const document=createSeedDocument();document.artworks[2].translations.en.medium='  ';
 const issue=draftIssue(document);
 assert.equal(issue.artworkId,document.artworks[2].id);
 assert.equal(issue.field,'Technique — English');
 assert.match(issue.message,/obligatoire/);
});

test('invalid print formats and missing page copy are caught before persistence', () => {
 const document=createSeedDocument();document.artworks[0].translations.fr.formats=[''];
 assert.equal(draftIssue(prepareEditorDraft(document)).field,'Formats — Français');
 const next=createSeedDocument();next.home.content.find(section=>section.type==='Introduction').props.fr='';
 assert.match(draftIssue(next).message,/Accueil · Présentation/);
});
