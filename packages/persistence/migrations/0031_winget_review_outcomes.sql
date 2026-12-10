UPDATE winget_submissions
SET document = json_set(
 document,
 '$.reviews',
 CASE json_extract(document, '$.reviews')
  WHEN 'Changes requested' THEN 'changes-requested'
  WHEN 'Awaiting review' THEN 'awaiting-review'
 END
)
WHERE json_valid(document)
 AND json_type(document, '$.reviews') = 'text'
 AND json_extract(document, '$.reviews') IN ('Changes requested', 'Awaiting review');
