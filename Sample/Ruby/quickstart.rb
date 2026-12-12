# frozen_string_literal: true

require "json"
require "net/http"
require "openssl"
require "uri"

HELP = <<~TEXT
  Plexe Public API sample

    industries
    partner-applications <partner-id> [skip take]
    create-customer <json-file>
    create-application <json-file>
    submit-banking-data <application-id> <json-file>
    process-application <application-id> <request-id>
    application-status <application-id>
    application-offer <application-id>
    required-documents <application-id>
    loan-balance <loan-id>
    estimate-loc <application-id> <amount> <weeks>
TEXT

ID_ROUTES = {
  "application-status" => "/api/Application/application-status/",
  "application-offer" => "/api/Application/application-offer/",
  "required-documents" => "/api/ApplicationApproval/get-required-documents/",
  "loan-balance" => "/api/Loan/get-total-balance/"
}.freeze

class SampleError < StandardError; end

# Sign in and send JSON requests to the configured Plexe API.
class PlexeClient
  def initialize
    @origin = parse_origin(ENV.fetch("PLEXE_BASE_URL", "https://apidemo.plexe.co"))
    @token = nil
  end

  def authenticate
    token = ENV["PLEXE_ACCESS_TOKEN"]
    if token.nil? || token.strip.empty?
      username = ENV["PLEXE_USERNAME"]
      password = ENV["PLEXE_PASSWORD"]
      if username.nil? || username.strip.empty? || password.nil? || password.strip.empty?
        raise SampleError, "Set PLEXE_USERNAME and PLEXE_PASSWORD or PLEXE_ACCESS_TOKEN."
      end

      login = request("POST", "/api/Authenication/login", { username: username, password: password })
      raise SampleError, "Expected a JSON object." unless login.is_a?(Hash)

      if login["requiresTwoFactor"] == true
        raise SampleError, "Sign-in requires two-factor verification. Complete it and supply the resulting token."
      end
      token = login["token"]
    end

    unless token.is_a?(String) && token.match?(%r{\A[A-Za-z0-9._~+/-]+=*\z})
      raise SampleError, "No valid bearer token was supplied or returned by sign-in."
    end

    @token = token
  end

  def request(method, route, body = nil)
    headers = { "Accept" => "application/json" }
    headers["Authorization"] = "Bearer #{@token}" if @token
    headers["Content-Type"] = "application/json" unless body.nil?
    data = body.nil? ? nil : JSON.generate(body)

    connection = Net::HTTP.new(@origin.hostname, @origin.port)
    connection.use_ssl = @origin.scheme == "https"
    connection.verify_mode = OpenSSL::SSL::VERIFY_PEER if connection.use_ssl?
    connection.open_timeout = 10
    connection.read_timeout = 30
    connection.write_timeout = 30
    # Net::HTTP does not follow redirects. Disable its retry even for the legacy processing GET.
    connection.max_retries = 0
    response = connection.start { |client| client.send_request(method, route, data, headers) }

    unless response.is_a?(Net::HTTPSuccess)
      raise SampleError, "Plexe returned HTTP #{response.code}. See the troubleshooting guide."
    end

    JSON.parse(response.body)
  rescue Net::OpenTimeout, Net::ReadTimeout, Net::WriteTimeout
    raise SampleError, "The request timed out. Check the API state before repeating a write."
  rescue SystemCallError, SocketError, IOError, Net::HTTPBadResponse, OpenSSL::SSL::SSLError
    raise SampleError, "The HTTPS request failed. Check the environment URL, network, and certificate."
  end

  private

  def parse_origin(value)
    uri = URI.parse(value)
    loopback = %w[127.0.0.1 localhost ::1].include?(uri.hostname&.downcase)
    if uri.hostname && (uri.scheme == "https" || (uri.scheme == "http" && loopback)) &&
       uri.port&.between?(1, 65_535) && ["", "/"].include?(uri.path) && uri.userinfo.nil? && !value.match?(/[\\?#[:space:]]/)
      return uri
    end

    raise SampleError, "PLEXE_BASE_URL must be an HTTPS origin without a path, query, or credentials."
  rescue URI::InvalidURIError, URI::InvalidComponentError
    raise SampleError, "PLEXE_BASE_URL must be an HTTPS origin without a path, query, or credentials."
  end
end

def read_id(value)
  if value.is_a?(String) && value.match?(/\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\z/i) &&
     value != "00000000-0000-0000-0000-000000000000"
    return value.downcase
  end

  raise SampleError, "Expected a non-empty Plexe GUID."
end

def read_integer(value, minimum, maximum, name)
  number = Integer(value, 10, exception: false)
  return number if value.match?(/\A[0-9]+\z/) && number&.between?(minimum, maximum)

  raise SampleError, "#{name} must be a whole number from #{minimum} to #{maximum}."
end

def expect_object(value)
  raise SampleError, "Expected a JSON object." unless value.is_a?(Hash)

  value
end

def expect_array(value)
  raise SampleError, "Expected a JSON array." unless value.is_a?(Array)

  value
end

def read_json_file(path)
  expect_object(JSON.parse(File.read(path, encoding: "bom|utf-8")))
rescue SystemCallError, IOError
  raise SampleError, "The JSON input file could not be read."
end

# Validate the command and any local payload before signing in or requesting data.
def create_request(command, args)
  case [command, args.length]
  when ["industries", 0]
    ["GET", "/api/Lookup/get-industries"]
  when ["partner-applications", 1], ["partner-applications", 3]
    partner = read_id(args[0])
    skip = args.length == 3 ? read_integer(args[1], 0, 2_147_483_647, "skip") : 0
    take = args.length == 3 ? read_integer(args[2], 1, 100, "take") : 20
    ["GET", "/api/Application/get-partner-applications/#{partner}?skip=#{skip}&take=#{take}"]
  when ["process-application", 2]
    ["POST", "/api/Application/process-application/#{read_id(args[0])}", { "requestId" => read_id(args[1]) }]
  when ["create-customer", 1]
    ["POST", "/api/Application/create-customer", read_json_file(args[0])]
  when ["create-application", 1]
    body = read_json_file(args[0])
    read_id(body["customerId"])
    details = body["extraInformation"]
    ssn = details["ssn"] if details.is_a?(Hash)
    unless ssn.is_a?(String) && !ssn.strip.empty?
      raise SampleError, "Add the approved test value for extraInformation.ssn to the JSON file."
    end
    ["POST", "/api/Application/create-application?sendLink=false", body]
  when ["submit-banking-data", 2]
    ["POST", "/api/Application/add-or-update-banking-data/#{read_id(args[0])}", read_json_file(args[1])]
  when ["estimate-loc", 3]
    application, amount, weeks = args
    unless amount.match?(/\A[0-9]{1,12}(?:\.[0-9]{1,2})?\z/) && Float(amount).positive?
      raise SampleError, "Supply a positive amount with up to two decimal places."
    end
    body = { amount: Float(amount), percentOfIncome: 0,
             terms: read_integer(weeks, 7, 52, "weeks"), fixedRepaymentCalculation: true }
    ["POST", "/api/Calculation/application-loc-calculation?applicationId=#{read_id(application)}", body]
  else
    return ["GET", ID_ROUTES.fetch(command) + read_id(args[0])] if args.length == 1 && ID_ROUTES.key?(command)

    raise SampleError, "Unknown command or incorrect arguments. Run with --help."
  end
end

def format_result(command, value)
  case command
  when "industries"
    expect_array(value)
  when "partner-applications"
    expect_array(value).map do |item|
      id, name, status = expect_object(item).values_at("id", "businessName", "statusName")
      { id: id, businessName: name, statusName: status }
    end
  when "required-documents"
    expect_array(value).map do |item|
      id, label, submitted = expect_object(item).values_at("id", "label", "submitted")
      { id: id, label: label, submitted: submitted }
    end
  when "create-customer"
    { customerId: read_id(expect_object(value)["id"]) }
  when "create-application"
    { applicationId: read_id(value) }
  when "process-application"
    { offerId: read_id(value) }
  when "submit-banking-data"
    raise SampleError, "Plexe did not accept the banking data." unless value == true

    true
  when "application-status"
    raise SampleError, "Expected a JSON string." unless value.is_a?(String)

    value
  else
    expect_object(value)
  end
end

if $PROGRAM_NAME == __FILE__
  if ARGV.empty? || [%w[-h], %w[--help]].include?(ARGV)
    puts HELP
    exit 0
  end

  begin
    command, *args = ARGV
    outgoing = create_request(command, args)
    client = PlexeClient.new
    client.authenticate
    puts JSON.pretty_generate(format_result(command, client.request(*outgoing)))
  rescue SampleError => error
    warn error.message
    exit 1
  rescue JSON::ParserError, JSON::GeneratorError, EncodingError
    warn "Expected valid JSON in the input file or API response."
    exit 1
  end
end
