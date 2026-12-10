// Capture image errors before the HTML parser reaches the animal photo.
document.addEventListener('error', function (event) {
  var target = event.target;
  if (target instanceof HTMLImageElement && target.classList.contains('animal-photo')) {
    target.hidden = true;
  }
}, true);
