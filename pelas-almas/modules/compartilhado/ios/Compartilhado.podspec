Pod::Spec.new do |s|
  s.name           = 'Compartilhado'
  s.version        = '1.0.0'
  s.summary        = 'Dados do dia compartilhados com widget e Atalhos'
  s.author         = ''
  s.homepage       = 'https://github.com/mathrs/nosotros-app'
  s.platforms      = { :ios => '16.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
