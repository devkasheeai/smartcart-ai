document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',event=>{
 const button=event.submitter;
 if(button?.matches('[data-submit-once]') && form.checkValidity()){
  if(form.dataset.submitting){event.preventDefault();return;}
  form.dataset.submitting='true';
  button.textContent='Saving your order…';
  button.setAttribute('aria-disabled','true');
 }
}));
